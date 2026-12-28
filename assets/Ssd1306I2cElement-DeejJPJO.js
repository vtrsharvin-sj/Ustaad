const s=["GND","VCC","SCL","SDA"],n=75-(s.length-1)*15/2,o=["#B4AEAB","#C08540","#009E9B","#007ADB"];function r(a){return a==="GND"?[{type:"power",signal:"GND"}]:a==="VCC"?[{type:"power",signal:"VCC"}]:a==="SCL"?[{type:"i2c",signal:"SCL"}]:a==="SDA"?[{type:"i2c",signal:"SDA"}]:[]}class l extends HTMLElement{_imageData=new ImageData(128,64);ctx=null;constructor(){super(),this.attachShadow({mode:"open"})}connectedCallback(){this.render(),this.initContext()}get pinInfo(){return s.map((t,e)=>({name:t,x:n+e*15,y:11,number:e+1,signals:r(t)}))}get canvas(){return this.shadowRoot?.querySelector("canvas")??null}set imageData(t){t instanceof ImageData&&(this._imageData=t)}get imageData(){return this._imageData}redraw(){this.ctx||this.initContext();try{this.ctx?.putImageData(this._imageData,0,0)}catch{}}initContext(){const t=this.canvas;this.ctx=t?.getContext("2d")??null,this.ctx?.putImageData(this._imageData,0,0)}render(){if(!this.shadowRoot)return;const t=[[8,8],[142,8],[8,110],[142,110]];this.shadowRoot.innerHTML=`
      <style>
        :host { display: inline-block; line-height: 0; position: relative; }
        svg { display: block; user-select: none; -webkit-user-select: none; }
        canvas {
          position: absolute;
          left: 11px;
          top: 30px;
          image-rendering: pixelated;
          pointer-events: none;
        }
      </style>
      <svg width="150" height="118" xmlns="http://www.w3.org/2000/svg">
        <!-- Blue PCB -->
        <rect stroke="#BE9B72" fill="#025CAF" x=".5" y=".5"
              width="149" height="117" rx="10" />

        <!-- Corner mounting holes -->
        <g fill="#59340A" stroke="#BE9B72" stroke-width="0.6">
          ${t.map(([e,i])=>`<circle cx="${e}" cy="${i}" r="4.5" />`).join("")}
        </g>

        <!-- The OLED itself: on the real module the glass is a PANEL BONDED
             ONTO the PCB, not a hole in it - it overhangs the 128x64 active
             area on every side, sits slightly proud of the board, and carries
             a flex tail down to the driver. Drawing it as a bare dark rect
             made the part read as a cut-out rather than one integrated piece. -->
        <rect x="6" y="26"
              width="138" height="77"
              rx="1.5" fill="#0C0E13" stroke="#3A3F4A" stroke-width="0.8" />
        <!-- glass bevel: the lit edge where the panel stands off the PCB -->
        <rect x="6" y="26"
              width="138" height="77"
              rx="1.5" fill="none" stroke="#565C68" stroke-width="0.5" opacity="0.55" />
        <!-- flex tail from the glass to the driver, under the panel -->
        <rect x="${11+128/2-22}" y="102"
              width="44" height="4" rx="1" fill="#8A6A2E" opacity="0.85" />
        <!-- 128 x 64 active area (the <canvas> paints exactly on top of this) -->
        <rect x="11" y="30" width="128" height="64" fill="#05070A" />
        <!-- specular sheen across the glass, so it reads as a screen -->
        <path d="M6 36 L144 26
                 L144 32 L6 43 Z"
              fill="#FFFFFF" opacity="0.045" pointer-events="none" />

        <!-- Star decoration, echoing the 8-pin part -->
        <path fill="#FFF" stroke="#FFF"
          d="M133 6.5l-1.4 2.6-3 .4 2.2 2-.53 2.83 2.75-1.34 2.75 1.34-.53-2.83 2.2-2-3-.4-1.4-2.6z" />

        <!-- 4-pin header + labels -->
        <g font-family="monospace" font-size="6" font-weight="300" fill="#FFF" text-anchor="middle">
          ${s.map((e,i)=>`<text x="${n+i*15}" y="23">${e}</text>`).join("")}
        </g>
        <g fill="#9D9D9A" stroke-width="0.4">
          ${s.map((e,i)=>`<circle stroke="${o[i]}" cx="${n+i*15}" cy="11" r="3.5" />`).join("")}
        </g>
      </svg>
      <canvas width="128" height="64"></canvas>
    `}}customElements.get("velxio-ssd1306-i2c-4pin")||customElements.define("velxio-ssd1306-i2c-4pin",l);
