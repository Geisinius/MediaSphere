using System.Collections.Concurrent;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace JellyBall;

internal sealed record World(Guid Revision, int Week, long Change, int Stride, Dictionary<string, Guid[]> Maps);

public sealed class Worlds(ILibraryManager library, IUserManager users, ILogger<Worlds> logger) : BackgroundService
{
    private sealed record Versions(World Current, World? Previous);
    private readonly ConcurrentDictionary<Guid, Versions> _worlds = new();
    private readonly SemaphoreSlim _builder = new(1);
    private long _change;
    internal static int Week(DateTime utc) => DateOnly.FromDateTime(utc).DayNumber / 7;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        void Changed<T>(object? sender, T args)
        {
            if (args is ItemChangeEventArgs e && e.Item is not (Season or Series or Episode or MediaBrowser.Controller.Entities.Movies.Movie)) return;
            Interlocked.Increment(ref _change);
        }
        library.ItemAdded += Changed;
        library.ItemUpdated += Changed;
        library.ItemRemoved += Changed;
        users.OnUserUpdated += Changed;
        try
        {
            using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5));
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                foreach (var (id, versions) in _worlds)
                {
                    if (versions.Current.Week == Week(DateTime.UtcNow) && versions.Current.Change == Interlocked.Read(ref _change)) continue;
                    try
                    {
                        if (users.GetUserById(id) is { } user) await Build(user, stoppingToken);
                        else _worlds.TryRemove(id, out _);
                    }
                    catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                    {
                        logger.LogError(ex, "JellyBall: Aktualisierung fehlgeschlagen, bisherige Belegung bleibt erhalten.");
                    }
                }
            }
        }
        finally
        {
            library.ItemAdded -= Changed;
            library.ItemUpdated -= Changed;
            library.ItemRemoved -= Changed;
            users.OnUserUpdated -= Changed;
        }
    }

    internal async Task<World?> Get(User user, Guid? revision, CancellationToken token)
    {
        if (!_worlds.TryGetValue(user.Id, out var versions))
            return revision.HasValue ? null : await Build(user, token);
        if (!revision.HasValue || versions.Current.Revision == revision) return versions.Current;
        return versions.Previous?.Revision == revision ? versions.Previous : null;
    }

    private async Task<World> Build(User user, CancellationToken token)
    {
        await _builder.WaitAsync(token);
        try
        {
            int week = Week(DateTime.UtcNow);
            long change = Interlocked.Read(ref _change);
            _worlds.TryGetValue(user.Id, out var old);
            if (old?.Current.Week == week && old.Current.Change == change) return old.Current;
            var watch = System.Diagnostics.Stopwatch.StartNew();
            var titles = ReadTitles(user, token);
            int stride = Placement.Stride(titles.Length);
            var slots = Placement.Slots(titles.Length, stride);
            var maps = Placement.Themes.ToDictionary(theme => theme, theme => Placement.Arrange(titles, slots, theme, week));
            if (old?.Current.Week == week && maps.All(p => p.Value.SequenceEqual(old.Current.Maps[p.Key])))
            {
                var unchanged = old.Current with { Change = change };
                _worlds[user.Id] = old with { Current = unchanged };
                return unchanged;
            }
            var world = new World(Guid.NewGuid(), week, change, stride, maps);
            _worlds[user.Id] = new(world, old?.Current);
            logger.LogInformation("JellyBall: {Count} Plätze für sechs Themen in {Time} ms vorbereitet.", titles.Length, watch.ElapsedMilliseconds);
            return world;
        }
        finally { _builder.Release(); }
    }

    private Title[] ReadTitles(User user, CancellationToken token)
    {
        IReadOnlyList<BaseItem> Query(BaseItemKind kind)
        {
            token.ThrowIfCancellationRequested();
            return library.GetItemList(new InternalItemsQuery(user)
            {
                IncludeItemTypes = [kind], Recursive = true, EnableTotalRecordCount = false,
                DtoOptions = new DtoOptions(false) { EnableUserData = false, ImageTypes = [ImageType.Primary],
                    Fields = [MediaBrowser.Model.Querying.ItemFields.Genres, MediaBrowser.Model.Querying.ItemFields.Tags] }
            });
        }
        var parents = Query(BaseItemKind.Series).ToDictionary(i => i.Id);
        var seasons = Query(BaseItemKind.Season).OfType<Season>().ToArray();
        var valid = new HashSet<Guid>();
        foreach (var ids in seasons.Select(s => s.Id).Chunk(400))
        {
            token.ThrowIfCancellationRequested();
            foreach (var (id, counts) in library.GetPlayedAndTotalCountBatch(ids, user))
                if (counts.Total > 0) valid.Add(id);
        }
        var titles = new Dictionary<Guid, Title>();
        foreach (var item in Query(BaseItemKind.Movie).Where(m => !m.IsVirtualItem)
                     .Concat(seasons.Where(s => valid.Contains(s.Id))))
        {
            var parent = item is Season season ? parents.GetValueOrDefault(season.SeriesId) : null;
            var poster = item.GetImageInfo(ImageType.Primary, 0) ?? parent?.GetImageInfo(ImageType.Primary, 0);
            titles[item.Id] = new Title(item.Id,
                item.Genres.Length > 0 ? item.Genres : parent?.Genres ?? [],
                item.Tags.Length > 0 ? item.Tags : parent?.Tags ?? [],
                item.ProductionYear ?? item.PremiereDate?.Year ?? parent?.ProductionYear,
                string.IsNullOrWhiteSpace(item.OfficialRating) ? parent?.OfficialRating : item.OfficialRating,
                item.RunTimeTicks, poster?.BlurHash);
        }
        return titles.Values.OrderBy(t => t.Id).ToArray();
    }
}

[ApiController, Authorize, Route("JellyBall/World")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class WorldController(Worlds worlds, IUserManager users, ILibraryManager library, IDtoService dto) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] string theme, [FromQuery] Guid? revision,
        [FromQuery] string? slots, CancellationToken token)
    {
        if (!Guid.TryParse(User.FindFirst("Jellyfin-UserId")?.Value, out var id) || id == Guid.Empty
            || users.GetUserById(id) is not { } user) return Unauthorized();
        if (!Placement.Themes.Contains(theme)) return BadRequest();
        var world = await worlds.Get(user, revision, token);
        if (world == null) return Ok(new { Expired = true });
        var map = world.Maps[theme];
        if (slots == null) return Ok(new { world.Revision, world.Stride, Count = map.Length });
        var requested = slots.Split(',');
        if (requested.Length > 100 || revision == null) return BadRequest();
        var positions = new Dictionary<Guid, int>();
        foreach (var s in requested)
        {
            if (!int.TryParse(s, out int pos) || pos < 0 || pos >= map.Length) return BadRequest();
            positions[map[pos]] = pos;
        }
        // Always query as the current user, even for an older, pinned placement.
        var options = new DtoOptions(false) { ImageTypes = [ImageType.Primary], ImageTypeLimit = 1 };
        var items = library.GetItemList(new InternalItemsQuery(user)
        {
            ItemIds = positions.Keys.ToArray(), Recursive = true, EnableTotalRecordCount = false,
            DtoOptions = options
        });
        var cards = dto.GetBaseItemDtos(items, options, user);
        return Ok(new { Items = cards.Where(c => positions.ContainsKey(c.Id))
            .Select(c => new { Slot = positions[c.Id], Item = c }) });
    }
}
