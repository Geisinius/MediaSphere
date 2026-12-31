import type { Theme } from './model';

// Category keys from Placement.cs, independent of the displayed language.
const hues:Record<string,number[]> = {
    Dunkel:[36,36,52], Hell:[255,252,232], Grau:[144,144,144], Rot:[255,48,48],
    Orange:[255,133,0], Gelb:[255,223,0], Grün:[40,220,85], Türkis:[0,235,220],
    Blau:[38,122,255], Violett:[159,66,255], Pink:[255,64,153]
};

export function edgeColor(theme?:Theme, category='') {
    const hue=theme==='color' ? hues[category] : undefined;
    return hue ? hue.map(channel=>Math.round(channel*.07)) : [0,0,0];
}

export function vignette(stage:HTMLElement) {
    const overlay=document.createElement('canvas');
    overlay.className='jb-fog';
    overlay.width=1024; overlay.height=640;
    overlay.setAttribute('aria-hidden','true');
    stage.append(overlay);
    const ctx=overlay.getContext('2d')!;
    const {width,height}=overlay;
    const pixels=ctx.createImageData(width,height);
    const feather=.65*.05+.35*Math.sqrt(.05);
    for(let i=0;i<width*height;i++){
        const x=2*(i%width+.5)/width-1;
        const y=2*(Math.floor(i/width)+.5)/height-1;
        const r=Math.sqrt(Math.sqrt(x**4+y**4));
        const t=Math.max(0,Math.min(1,1-(1-r)/feather));
        pixels.data[i*4+3]=255*t*t*(3-2*t);
    }
    ctx.putImageData(pixels,0,0);
    // Replace RGB only, preserving the original feather and transparent centre.
    ctx.globalCompositeOperation='source-in';
    let previous='0,0,0';
    return (theme?:Theme,category?:string)=>{
        const rgb=edgeColor(theme,category).join(',');
        if (previous===rgb) return;
        previous=rgb;
        ctx.fillStyle=`rgb(${rgb})`;
        ctx.fillRect(0,0,width,height);
    };
}
