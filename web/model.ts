export interface Item {
    Id: string;
    Name?: string;
    Type?: string;
    SeriesId?: string;
    ServerId?: string;
    SeriesName?: string;
    ProductionYear?: number;
    ImageTags?: Record<string, string>;
    SeriesPrimaryImageTag?: string;
    UserData?: { Played?: boolean };
}

export type Theme = 'genre' | 'decade' | 'rating' | 'runtime' | 'tags' | 'color';
export const themes: Record<Theme, string> = {
    genre: 'Genre', decade: 'Jahrzehnt', rating: 'Altersfreigabe',
    runtime: 'Laufzeit', tags: 'Kategorien / Tags', color: 'Posterfarbe'
};

export interface Entry {
    item: Item;
    category?: string;
    year?: number;
    posterId?: string;
    posterTag?: string;
}

export function asEntry(item: Item): Entry | null {
    if (!item.Id || (item.Type !== 'Movie' && item.Type !== 'Season')) return null;
    const own = item.ImageTags?.Primary;
    const tag = own || item.SeriesPrimaryImageTag;
    return {
        item, year: item.ProductionYear, posterTag: tag,
        posterId: own ? item.Id : tag ? item.SeriesId : undefined
    };
}
