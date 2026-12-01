import * as THREE from "three";

/** A seamless studio cyclorama: rose bounce, a luminous halo and broad softbox rays. */
export function createStudioBackdrop(dark = false, reduced = false) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, toneMapped: false,
    uniforms: { uDark: { value: dark ? 1 : 0 }, uTime: { value: 0 }, uAspect: { value: 1.6 } },
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,1.0,1.0); }`,
    fragmentShader: `precision highp float;
      varying vec2 vUv; uniform float uDark; uniform float uTime; uniform float uAspect;
      float glow(vec2 p,vec2 c,vec2 scale){vec2 d=(p-c)*scale;return exp(-dot(d,d));}
      void main(){
        vec2 p=vUv;
        vec3 base=mix(vec3(1.0,.973,.988),vec3(.075,.045,.087),uDark);
        vec3 rose=mix(vec3(.97,.60,.79),vec3(.40,.10,.28),uDark);
        vec3 peach=mix(vec3(1.0,.86,.80),vec3(.22,.10,.18),uDark);
        float breath=1.0+.025*sin(uTime*.3);
        float halo=glow(p,vec2(.51,.52),vec2(1.65*uAspect,2.1))*breath;
        vec3 col=mix(base,rose,halo*mix(.42,.68,uDark));
        col=mix(col,peach,glow(p,vec2(.30,.70),vec2(3.0,3.2))*.21);
        // Light falls from a high-left softbox, widening gently toward the floor.
        float beamX=p.x-(.08+.33*(1.0-p.y));
        float width=.035+.13*(1.0-p.y);
        float rays=exp(-pow(beamX/width,2.0))*.24;
        rays+=exp(-pow((beamX-.16)/(.018+.06*(1.0-p.y)),2.0))*.12;
        rays+=exp(-pow((beamX+.20)/(.04+.09*(1.0-p.y)),2.0))*.09;
        rays*=smoothstep(.07,.4,p.y)*(1.0-smoothstep(.88,1.15,p.y));
        col=mix(col,mix(vec3(1.0,.78,.91),vec3(.55,.19,.39),uDark),rays*.65);
        float pool=glow(p,vec2(.52,.23),vec2(2.1*uAspect,7.0));
        col=mix(col,rose,pool*mix(.12,.17,uDark));
        // A cool, quiet bounce behind the feet separates the warm plum silhouette.
        float lowBounce=glow(p,vec2(.52,.18),vec2(1.6*uAspect,5.5));
        col=mix(col,vec3(.28,.23,.31),lowBounce*.22*uDark);
        // Fade into the surrounding studio chrome without a canvas boundary.
        float edge=smoothstep(0.0,.12,p.y)*(1.0-smoothstep(.88,1.0,p.y));
        col=mix(base,col,edge);
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.name = "rose-studio-cyclorama"; mesh.frustumCulled = false; mesh.renderOrder = -10000;
  let goal = dark ? 1 : 0;
  return {
    mesh,
    setTheme: theme => { goal = theme === "black" ? 1 : 0; },
    update: (dt, time, aspect) => {
      material.uniforms.uDark.value += (goal - material.uniforms.uDark.value) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
      material.uniforms.uTime.value = reduced ? 0 : time;
      material.uniforms.uAspect.value = aspect;
    },
  };
}
