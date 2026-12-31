namespace JellyBall;

internal sealed record Title(Guid Id, string[] Genres, string[] Tags, int? Year, string? Rating, long? Ticks, string? Hash);

internal readonly record struct Placed(Guid Id, string Category);

internal static class Placement
{
    internal static readonly string[] Themes = ["genre", "tags", "decade", "rating", "runtime", "color"];
    internal static readonly (int X, int Y)[] Diamond = Enumerable.Range(-3, 7)
        .SelectMany(y => Enumerable.Range(Math.Abs(y) - 5, 10 - 2 * Math.Abs(y)).Select(x => (x, y))).ToArray();

    internal static string? Color(string? hash)
    {
        if (hash is not { Length: >= 6 }) return null;
        const string alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~";
        int value = 0;
        foreach (char ch in hash.AsSpan(2, 4))
        {
            int digit = alphabet.IndexOf(ch);
            if (digit < 0) return null;
            value = value * 83 + digit;
        }
        int r = value >> 16 & 255, g = value >> 8 & 255, b = value & 255;
        int max = Math.Max(r, Math.Max(g, b)), min = Math.Min(r, Math.Min(g, b));
        double d = max - min;
        if (max < 48) return "Dunkel";
        if (min > 205) return "Hell";
        if (d < 35) return "Grau";
        double hue = max == r ? (g-b)/d : max == g ? 2+(b-r)/d : 4+(r-g)/d;
        return ((hue * 60 + 360) % 360) switch
        {
            < 15 => "Rot", < 45 => "Orange", < 75 => "Gelb", < 165 => "Grün",
            < 195 => "Türkis", < 255 => "Blau", < 290 => "Violett", < 345 => "Pink", _ => "Rot"
        };
    }

    private static string? Category(Title t, string theme, Random rng) => theme switch
    {
        "genre" when t.Genres.Length > 0 => t.Genres[rng.Next(t.Genres.Length)],
        "tags" when t.Tags.Length > 0 => t.Tags[rng.Next(t.Tags.Length)],
        "rating" => t.Rating,
        "color" => Color(t.Hash),
        "decade" when t.Year is int year => $"{year / 10 * 10}er",
        "runtime" when t.Ticks > 0 => TimeSpan.FromTicks(t.Ticks.Value).TotalMinutes switch
        {
            < 60 => "Unter 1 Stunde", < 100 => "1–1⅔ Stunden", < 140 => "1⅔–2⅓ Stunden",
            < 240 => "2⅓–4 Stunden", _ => "Über 4 Stunden"
        },
        _ => null
    };

    // Slot = (x + stride*y) mod count. A step to the right visits every slot.
    // Prefer a long return path in both directions and, where possible, complete diamonds.
    internal static int Stride(int n)
    {
        if (n <= 1) return 1;
        int ideal = (int)Math.Ceiling(Math.Sqrt(n * 1.65));
        if (n >= 500)
        {
            int aligned = Math.Max(1, (int)Math.Round((ideal + 13) / 46.0)) * 46 - 13;
            // Avoid short cycles when holding the vertical arrow on a remote.
            if (Coprime(n,aligned)) return aligned;
            for (int delta = 1; delta <= 3; delta++)
                if (Coprime(n,aligned+delta*46) && aligned+delta*46 < ideal*2) return aligned+delta*46;
            while (!Coprime(n,ideal)) ideal++;
            return ideal;
        }
        int best = 1;
        double score = -1;
        for (int s = 1; s < n; s++)
        {
            if (!Coprime(n,s)) continue;
            double distance = n;
            for (int y = 1; y <= ideal; y++)
            {
                int dx = Math.Min(y*s % n, n - y*s % n);
                distance = Math.Min(distance, Math.Sqrt(dx*dx + y*y*2.7225));
            }
            if (n >= 46 && Diamond.Select(p => Mod(p.X+s*p.Y,n)).Distinct().Count() == 46) distance += 5;
            if (distance > score) { best = s; score = distance; }
        }
        return best;
    }

    private static bool Coprime(int a, int b)
    {
        while (b != 0) (a,b) = (b,a%b);
        return a == 1;
    }

    private static int Mod(int x, int n) => (x % n + n) % n;
    internal static int[][] Slots(int n, int stride)
    {
        if (n == 0) return [];
        var result = new List<int[]>();
        var used = new bool[n];
        var seen = new bool[n];
        var queue = new Queue<int>();
        int left = n;
        for (int start = 0; start < n && left > 0; start++)
        {
            if (used[start]) continue;
            queue.Enqueue(start);
            seen[start] = true;
            while (queue.TryDequeue(out int center) && left > 0)
            {
                var patch = new List<int>(46);
                foreach (var p in Diamond)
                {
                    int i = Mod(center + p.X + p.Y * stride, n);
                    if (used[i]) continue;
                    used[i] = true;
                    left--;
                    patch.Add(i);
                }
                if (patch.Count > 0) result.Add(patch.ToArray());
                foreach (int d in new[] {6+4*stride, -7+3*stride, -6-4*stride, 7-3*stride})
                {
                    int i = Mod(center+d, n);
                    if (!seen[i]) { seen[i] = true; queue.Enqueue(i); }
                }
            }
        }
        return result.ToArray();
    }

    internal static Placed[] Arrange(Title[] input, int[][] slots, string theme, int week)
    {
        var rng = new Random(unchecked(week * 17 + Array.IndexOf(Themes, theme)));
        var ids = new Placed[input.Length];
        var groups = input.GroupBy(t => Category(t, theme, rng) ?? "").OrderBy(g => g.Key, StringComparer.Ordinal)
            .Select(g => {
                var members = g.Select(t => new Placed(t.Id,g.Key)).ToArray();
                rng.Shuffle(members);
                return (g.Key, Ids: new Queue<Placed>(members));
            }).ToArray();
        rng.Shuffle(groups);
        var patches = slots.ToArray();
        rng.Shuffle(patches);
        var unknown = groups.FirstOrDefault(g => g.Key.Length == 0).Ids ?? new Queue<Placed>();
        var known = new PriorityQueue<Queue<Placed>, int>();
        foreach (var g in groups) if (g.Key.Length > 0) known.Enqueue(g.Ids, -g.Ids.Count);
        foreach (var patch in patches.OrderByDescending(p => p.Length))
        {
            var chunk = new Placed[patch.Length];
            int i = 0;
            while (i < chunk.Length)
            {
                var source = (i > 0 && unknown.Count > 0) || known.Count == 0 ? unknown : known.Dequeue();
                while (i < chunk.Length && source.TryDequeue(out var id)) chunk[i++] = id;
                if (source != unknown && source.Count != 0) known.Enqueue(source, -source.Count);
            }
            rng.Shuffle(chunk);
            for (int j = 0; j < patch.Length; j++) ids[patch[j]] = chunk[j];
        }
        return ids;
    }
}
