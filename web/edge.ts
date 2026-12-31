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
}
