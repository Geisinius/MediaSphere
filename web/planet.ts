import { quad } from './projection';

// A single projection for the CSS controls and all vertices of every cover.
const vertex = `#version 300 es
uniform vec4 rect;
uniform vec4 lens;
out vec2 uv;
void main(){
    uv=vec2(gl_VertexID%17, gl_VertexID/17)/16.;
    vec2 p=rect.xy+uv*rect.zw;
    p*=lens.z*inversesqrt(1.+lens.w*dot(p,p));
    gl_Position=vec4(p*lens.xy,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D poster;
uniform vec4 rect;
uniform vec4 border;
uniform vec3 crop;
in vec2 uv;
out vec4 color;
void main(){
    vec2 q=abs(uv-.5)*rect.zw-.5*rect.zw+crop.z;
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-crop.z;
    float aa=max(.25,fwidth(d));
    vec3 rgb=texture(poster,(uv-.5)*crop.xy+.5).rgb;
    if(border.a>0.) rgb=mix(rgb,border.rgb,smoothstep(-3.-aa,-3.+aa,d));
    float alpha=1.-smoothstep(-aa,0.,d);
    color=vec4(rgb*alpha,alpha);
}`;

type Cover = { image:HTMLImageElement; texture?:WebGLTexture; used:boolean };
type Box = { w:number; h:number; left:number; top:number; radius:number };
export class Planet {
    private canvas = document.createElement('canvas');
    private gl: WebGL2RenderingContext | null;
    private program?:WebGLProgram;
    private uniforms!: Record<string, WebGLUniformLocation|null>;
    private covers = new Map<string,Cover>();
    private boxes = new WeakMap<HTMLElement,Box>();
    private width=0; private height=0; private k=0; private scale=1;
    private tint=[0,.64,.86];
    private active=false;
    private lost = () => { this.gl=null; this.wake(); };
    constructor(private stage:HTMLElement, private cache:Map<string,string>, private wake:()=>void) {
        this.canvas.setAttribute('aria-hidden','true');
        // Decide before loading any covers. WebGL support alone says little
        // about performance, and switching after the first frame is visible.
        const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
        const cores=navigator.hardwareConcurrency;
        if ((cores>0 && cores<=4) || (memory && memory<=4)) {
            this.gl=null;
            return;
        }
        try { this.gl=this.canvas.getContext('webgl2',{alpha:true,antialias:true,depth:false}); }
        catch { this.gl=null; }
        if (!this.gl) return;
        const gl=this.gl;
        try {
            const program=this.program=gl.createProgram()!;
            for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
                const shader=gl.createShader(kind)!;
                gl.shaderSource(shader,source); gl.compileShader(shader);
                if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)||'Shader');
                gl.attachShader(program,shader); gl.deleteShader(shader);
            }
            gl.linkProgram(program);
            if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)||'Programm');
            gl.useProgram(program);
            this.uniforms={};
            for(const key of ['rect','lens','border','crop']) this.uniforms[key]=gl.getUniformLocation(program,key);
            const indices:number[]=[];
            for(let y=0;y<16;y++) for(let x=0;x<16;x++) {
                const i=y*17+x; indices.push(i,i+1,i+17,i+1,i+18,i+17);
            }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
            this.canvas.addEventListener('webglcontextlost',this.lost);
            stage.prepend(this.canvas);
        } catch(error) { console.warn('MediaSphere: CSS-Projektion',error); this.gl=null; }
    }
    begin(w:number,h:number,strength:number) {
        // Leave the horizon beyond the corners. The wall fills the viewport.
        this.scale=1+.34*strength;
        this.k=1.27*strength*4/(w*w+h*h);
        this.width=w; this.height=h;
        const gl=this.gl;
        this.active=!!gl && strength>0;
        for(const cover of this.covers.values()) cover.used=false;
        this.canvas.hidden=!this.active;
        if(gl && this.active){
            const density=Math.min(devicePixelRatio,2,Math.sqrt(8300000/(w*h)));
            const width=Math.round(w*density),height=Math.round(h*density);
            if(this.canvas.width!==width||this.canvas.height!==height){
                this.canvas.width=width;this.canvas.height=height;
                gl.viewport(0,0,width,height);
                const rgb=getComputedStyle(this.stage.parentElement!.querySelector('h2 i')!).color.match(/\d+/g);
                if(rgb) this.tint=rgb.slice(0,3).map(n=>Number(n)/255);
            }
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform4f(this.uniforms.lens,2/w,-2/h,this.scale,this.k);
        }
        return 1/Math.sqrt(this.scale**2-strength*1.27);
    }
    private project(x:number,y:number){
        const s=this.scale/Math.sqrt(1+this.k*(x*x+y*y));
        return {x:x*s,y:y*s};
    }
    // Invert the shader projection for poster clicks. Native buttons and
    // captions are drawn by the DOM and keep their own hit targets.
    point(x:number,y:number) {
        if(!this.active) return null;
        const bounds=this.stage.getBoundingClientRect();
        const u=x-bounds.left-this.width/2, v=y-bounds.top-this.height/2;
        const factor=Math.sqrt(this.scale**2-this.k*(u*u+v*v));
        return {x:u/factor,y:v/factor};
    }
    transform(x:number,y:number,w:number,h:number){
        const l=x-w/2,t=y-h/2;
        if(!this.k) return `translate(${l}px,${t}px)`;
        const a=this.project(l,t),b=this.project(l+w,t),c=this.project(l+w,t+h),d=this.project(l,t+h);
        if(Math.min(a.x,d.x)>this.width/2 || Math.max(b.x,c.x)<-this.width/2 ||
           Math.min(a.y,b.y)>this.height/2 || Math.max(c.y,d.y)<-this.height/2) return '';
        return `matrix3d(${quad(w,h,a,b,c,d).join(',')})`;
    }
    private load(url:string) {
        const image=new Image();
        const cover:Cover={image,used:true}; this.covers.set(url,cover);
        image.onload=()=>{
            const gl=this.gl;
            if(!gl || this.covers.get(url)!==cover) return;
            cover.texture=gl.createTexture()!;
            gl.bindTexture(gl.TEXTURE_2D,cover.texture);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
            gl.generateMipmap(gl.TEXTURE_2D); this.wake();
        };
        image.src=url;
        return cover;
    }
    poster(el:HTMLElement,x:number,y:number,w:number,h:number,selected:boolean,changed:boolean){
        const gl=this.gl, url=this.cache.get(el.dataset.jbLoaded || '');
        const cover=this.active && url ? this.covers.get(url) || this.load(url) : undefined;
        const slot=el.closest<HTMLElement>('.jb-slot')!;
        slot.classList.toggle('jb-surface',!!cover?.texture);
        if(!cover||!gl) return;
        cover.used=true;
        if(!cover.texture) return;
        let box=this.boxes.get(el);
        if(!box||changed){
            let left=0,top=0;
            for(let e:HTMLElement|null=el;e&&e!==slot;e=e.offsetParent as HTMLElement|null){left+=e.offsetLeft;top+=e.offsetTop;}
            box={left,top,w:el.offsetWidth,h:el.offsetHeight,radius:parseFloat(getComputedStyle(el).borderTopLeftRadius)||0};
            this.boxes.set(el,box);
        }
        const ratio=box.w*cover.image.naturalHeight/(box.h*cover.image.naturalWidth);
        gl.uniform3f(this.uniforms.crop,Math.min(1,ratio),Math.min(1,1/ratio),box.radius);
        gl.uniform4f(this.uniforms.rect,x-w/2+box.left,y-h/2+box.top,box.w,box.h);
        gl.uniform4f(this.uniforms.border,this.tint[0],this.tint[1],this.tint[2],selected?1:0);
        gl.bindTexture(gl.TEXTURE_2D,cover.texture);
        gl.drawElements(gl.TRIANGLES,1536,gl.UNSIGNED_SHORT,0);
    }
    end(){
        for(const [url,c] of this.covers) if(!c.used){
            c.image.onload=null;
            if(c.texture) this.gl?.deleteTexture(c.texture);
            this.covers.delete(url);
        }
    }
    destroy(){
        this.canvas.removeEventListener('webglcontextlost',this.lost);
        this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
        this.gl=null; this.covers.clear(); this.canvas.remove();
    }
}
