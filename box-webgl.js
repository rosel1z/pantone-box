import * as T from './vendor/three.module.min.js';

export function createWebGLBox(host) {
  const renderer = new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-hidden','true');
  host.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35,1,.01,100);
  const studio = new T.Scene();
  studio.background = new T.Color(.65,.65,.65);
  function softbox(w,h,x,y,z,power) {
    const panel = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
      color:new T.Color(power,power,power),side:T.DoubleSide
    }));
    panel.position.set(x,y,z);
    panel.lookAt(0,0,0);
    studio.add(panel);
  }
  softbox(2,3.6,-2.5,2.6,3.1,6);
  softbox(.55,3.4,2.5,1.5,1.4,4.5);
  softbox(3,1.2,0,4,-1,3);
  const pmrem = new T.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio,.018,.05,20);
  scene.environment = environment.texture;
  scene.environmentIntensity = .82;
  studio.traverse(obj=>{if(obj.isMesh){obj.geometry.dispose();obj.material.dispose();}});
  pmrem.dispose();
  scene.add(new T.HemisphereLight(0xffffff,0xc8c8c8,1.45));
  const key = new T.DirectionalLight(0xffffff,2.3);
  key.position.set(-3,5,4);
  scene.add(key);
  const fill = new T.DirectionalLight(0xffffff,.9);
  fill.position.set(3,2,-2);
  scene.add(fill);

  const root = new T.Group();
  scene.add(root);
  const inside = new T.MeshStandardMaterial({color:0xf6f4f0,roughness:.86});
  const cutEdge = new T.MeshStandardMaterial({color:0xded6c9,roughness:.65});
  const outer = Object.fromEntries(['top','front','back','left','right','plain'].map(face=>[face,new T.MeshPhysicalMaterial({
    color:0xffffff,metalness:0,roughness:.17,clearcoat:1,clearcoatRoughness:.075,ior:1.48,envMapIntensity:1.35
  })]));
  let lid, tongue, flaps = [];
  let width=1,depth=1,height=.3,thickness=.004;
  let opening=0,target=0,yaw=.68,pitch=.50;
  let frame,previous=0,drag;
  let geometryKey='',textureKey='';
  const imageIds = new WeakMap();
  let nextImageId = 1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function request() { if(!frame) frame=requestAnimationFrame(render); }
  function panel(parent,w,h,d,x,y,z,face,outerSide,innerSide) {
    const materials = Array(6).fill(cutEdge);
    materials[outerSide] = outer[face];
    materials[innerSide] = inside;
    const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),materials);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function rebuild(dimensions) {
    [width,depth,height] = dimensions.map(value=>value/Math.max(...dimensions)*1.55);
    thickness = Math.min(.006,width/30,depth/30,height/18);
    root.traverse(obj=>{if(obj.isMesh)obj.geometry.dispose();});
    root.clear();
    flaps=[];
    const t=thickness,w=width,d=depth,h=height;
    panel(root,w,t,d,0,t/2,0,'plain',3,2);
    panel(root,t,h-t,d,-w/2+t/2,(h+t)/2,0,'left',1,0);
    panel(root,t,h-t,d,w/2-t/2,(h+t)/2,0,'right',0,1);
    panel(root,w-2*t,h-t,t,0,(h+t)/2,d/2-t/2,'front',4,5);
    panel(root,w-2*t,h-t,t,0,(h+t)/2,-d/2+t/2,'back',5,4);
    lid = new T.Group();
    lid.position.set(0,h,-d/2);
    root.add(lid);
    panel(lid,w,t,d,0,t/2,d/2,'top',2,3);
    tongue=new T.Group();
    tongue.position.set(0,0,d-1.5*t);
    lid.add(tongue);
    const length=Math.min(h*.65,d*.3,w*.25);
    const shape=new T.Shape();
    const a=w*.44,r=Math.min(w*.04,length*.2);
    shape.moveTo(-a,0); shape.lineTo(a,0);shape.lineTo(a,length-r);
    shape.quadraticCurveTo(a,length,a-r,length);
    shape.lineTo(-a+r,length);shape.quadraticCurveTo(-a,length,-a,length-r);shape.closePath();
    const geo=new T.ExtrudeGeometry(shape,{depth:t,bevelEnabled:false,steps:1});
    // Local +Z points toward the front of the lid, and folds down when closed.
    geo.rotateX(Math.PI/2);
    const tab=new T.Mesh(geo,[outer.plain,cutEdge]);
    tab.material[0].side=T.DoubleSide;
    tongue.add(tab);
    for(const side of [-1,1]) {
      const hinge = new T.Group();
      hinge.position.set(side*(w/2-t),h-2*t,0);
      root.add(hinge);
      const reach=Math.min(w*.43,d*.6);
      panel(hinge,reach,t,d*.82,-side*reach/2,0,0,'plain',2,3);
      flaps.push({hinge,side});
    }
  }
  function updateTextures(rgb,art) {
    const identity = image => {
      if(!imageIds.has(image))imageIds.set(image,nextImageId++);
      return imageIds.get(image);
    };
    const key=JSON.stringify([rgb,width,depth,height,Object.entries(art).map(([face,item])=>[face,identity(item.image),item.scale])]);
    if(key===textureKey)return;

    const sizes={top:[width,depth],front:[width,height],back:[width,height],left:[depth,height],right:[depth,height],plain:[1,1]};
    for(const [face,material] of Object.entries(outer)) {
      const item=art[face];
      if (!item) {
        if (material.map) {
          material.map.dispose();
          material.map=null;
          material.needsUpdate=true;
        }
        material.color.setRGB(...rgb.map(value=>value/255),T.SRGBColorSpace);
        continue;
      }
      material.color.setHex(0xffffff);
      material.map?.dispose();
      const canvas=document.createElement('canvas');
      const dims=sizes[face];
      canvas.width=Math.max(16,Math.round(1024*dims[0]/Math.max(...dims)));
      canvas.height=Math.max(16,Math.round(1024*dims[1]/Math.max(...dims)));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='rgb('+rgb.join(',')+')';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      {
        const scale=Math.min(canvas.width/item.image.naturalWidth,canvas.height/item.image.naturalHeight)*item.scale/100;
        const w=item.image.naturalWidth*scale,h=item.image.naturalHeight*scale;
        ctx.drawImage(item.image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
      }
      const texture=new T.CanvasTexture(canvas);
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      material.map=texture;
      material.needsUpdate=true;
    }
    textureKey=key;
  }
  function render(time) {
    frame=null;
    const elapsed=Math.min(40,previous?time-previous:16);previous=time;
    opening+=(target-opening)*(reduced.matches?1:1-Math.exp(-elapsed/110));
    if(Math.abs(target-opening)<.002)opening=target;
    lid.rotation.x=-opening*1.95;
    tongue.rotation.x=Math.PI/2-opening*1.1;
    tongue.visible=opening>.02;
    for(const {hinge,side} of flaps) {
      hinge.rotation.z=-side*opening*1.18;
      hinge.visible=opening>.02;
    }
    const center=new T.Vector3(0,height*.45+opening*depth*.18,0);
    const aspect=host.clientWidth/Math.max(1,host.clientHeight);
    const radius=Math.hypot(width,depth,height)+opening*depth*.45;
    const distance=radius/(2*Math.tan(T.MathUtils.degToRad(35/2)))*Math.max(1,1/aspect)*1.17;
    camera.aspect=aspect;
    camera.position.set(center.x+distance*Math.sin(yaw)*Math.cos(pitch),center.y+distance*Math.sin(pitch),center.z+distance*Math.cos(yaw)*Math.cos(pitch));
    camera.lookAt(center);camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    if(opening!==target)request();
  }
  new ResizeObserver(()=>{renderer.setSize(host.clientWidth,host.clientHeight,false);request();}).observe(host);
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',event=>{
    if(drag||(event.pointerType==='mouse'&&event.button!==0))return;
    canvas.setPointerCapture(event.pointerId);drag={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==drag?.id)return;
    yaw-=(event.clientX-drag.x)*.01;pitch=T.MathUtils.clamp(pitch+(event.clientY-drag.y)*.008,-.35,1.3);
    drag.x=event.clientX;drag.y=event.clientY;request();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  host.addEventListener('keydown',event=>{
    const movement={ArrowLeft:[.15,0],ArrowRight:[-.15,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[event.key];
    if(!movement)return;
    event.preventDefault();yaw+=movement[0];pitch=T.MathUtils.clamp(pitch+movement[1],-.35,1.3);request();
  });
  return (dimensions,construction,isOpen,lamp,rgb,art={})=>{
    const key=dimensions.join('x');
    if(key!==geometryKey){rebuild(dimensions);geometryKey=key;}
    updateTextures(rgb,art);target=Number(isOpen);request();
  };
}
