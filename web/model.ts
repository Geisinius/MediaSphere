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
export function tr(de:string,en:string) {
    return /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language) ? de : en;
}
export function themes(): Record<Theme,string> {
    return { color:tr('Posterfarbe','Poster color'), genre:'Genre', decade:tr('Jahrzehnt','Decade'),
        rating:tr('Altersfreigabe','Age rating'), runtime:tr('Laufzeit','Runtime'), tags:tr('Kategorien / Tags','Categories / Tags') };
}
const colors:Record<string,string>={Dunkel:'Dark',Hell:'Light',Grau:'Gray',Rot:'Red',Gelb:'Yellow',Grün:'Green',Türkis:'Turquoise',Blau:'Blue',Violett:'Purple'};
export function category(theme:Theme,value='') {
    if(theme==='color') return tr(value,colors[value] || value);
    if(theme==='decade') return tr(value,value.replace(/er$/,'s'));
    if(theme==='runtime') return tr(value,value.replace('Unter','Under').replace('Über','Over').replace('Stunden','hours').replace('Stunde','hour'));
    return value;
}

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
