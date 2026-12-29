import * as THREE from 'three';

const host=document.getElementById('earth-canvas');
const width=2048,height=1024,longitudeOffset=55;
let features=[],visited=new Set((window.rahishoState?.countries)||[]),dragging=false,dragged=false,lastX=0,lastY=0,hovered=null,spinBoost=0,lastHoverAt=0;
let fallbackCtx=null,fallbackLastFrame=0;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(34,1,.1,80);camera.position.set(0,0,3.45);
let renderer,webglAvailable=true;
try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})}
catch(error){
  webglAvailable=false;
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-label','کره‌ی تعاملی؛ برای انتخاب کشور روی آن بزن');canvas.tabIndex=0;fallbackCtx=canvas.getContext('2d');
  renderer={domElement:canvas,capabilities:{getMaxAnisotropy:()=>1},setPixelRatio(){},setSize(w,h){const ratio=Math.min(window.devicePixelRatio||1,1.5);canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));canvas.style.width=`${w}px`;canvas.style.height=`${h}px`;fallbackCtx?.setTransform(ratio,0,0,ratio,0,0)},render(){drawFallbackGlobe()}};
  console.warn('WebGL is unavailable; showing the interactive 2D globe fallback.',error);
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));renderer.setSize(400,360,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.domElement.setAttribute('aria-label','کره‌ی سه‌بعدی؛ برای انتخاب کشور روی آن بزن');renderer.domElement.tabIndex=0;host.append(renderer.domElement);
const earthGroup=new THREE.Group();scene.add(earthGroup);
const sphereGeometry=new THREE.SphereGeometry(1,96,72);
const textureCanvas=document.createElement('canvas');textureCanvas.width=width;textureCanvas.height=height;
const ctx=textureCanvas.getContext('2d',{alpha:true});
const mapTexture=new THREE.CanvasTexture(textureCanvas);mapTexture.colorSpace=THREE.SRGBColorSpace;mapTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
const earthMaterial=new THREE.MeshBasicMaterial({color:0x0b2638});
const earth=new THREE.Mesh(sphereGeometry,earthMaterial);earth.rotation.y=0;earthGroup.add(earth);
const boundaryGeometry=new THREE.SphereGeometry(1.003,96,72);
const boundaryMesh=new THREE.Mesh(boundaryGeometry,new THREE.MeshBasicMaterial({map:mapTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
earthGroup.add(boundaryMesh);
const satelliteLoader=new THREE.TextureLoader();
satelliteLoader.load('https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a002900/a002915/bluemarble-2048.png',texture=>{
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  // Shift the equirectangular NASA map to match the longitude convention used by the country geometry.
  const source=texture.image,aligned=document.createElement('canvas');aligned.width=source.width;aligned.height=source.height;
  const a=aligned.getContext('2d'),shift=Math.round(source.width*longitudeOffset/360);
  a.drawImage(source,shift,0,source.width-shift,source.height,0,0,source.width-shift,source.height);
  a.drawImage(source,0,0,shift,source.height,source.width-shift,0,shift,source.height);
  const alignedTexture=new THREE.CanvasTexture(aligned);alignedTexture.colorSpace=THREE.SRGBColorSpace;alignedTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  earthMaterial.map=alignedTexture;earthMaterial.color.set(0xffffff);earthMaterial.needsUpdate=true;
},undefined,error=>console.warn('NASA Blue Marble texture could not be loaded; using the dark globe fallback.',error));

const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(1.055,72,56),new THREE.ShaderMaterial({
  vertexShader:`varying vec3 n;varying vec3 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.0);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec3 n;varying vec3 v;void main(){float f=pow(1.0-max(dot(normalize(n),normalize(v)),0.0),3.3);gl_FragColor=vec4(0.30,0.65,1.0,f*0.68);}`,
  transparent:true,side:THREE.BackSide,depthWrite:false,blending:THREE.AdditiveBlending
}));earthGroup.add(atmosphere);

const glowMaterial=new THREE.SpriteMaterial({map:makeGlow(),color:0x256fbd,transparent:true,opacity:.35,depthWrite:false,blending:THREE.AdditiveBlending});
const glow=new THREE.Sprite(glowMaterial);glow.scale.set(3.1,3.1,1);glow.position.z=-.25;scene.add(glow);

const starsGeometry=new THREE.BufferGeometry();
const starCoords=new Float32Array(820*3);
for(let i=0;i<820;i++){const radius=THREE.MathUtils.randFloat(2.3,6.8),theta=Math.random()*Math.PI*2,phi=Math.acos(THREE.MathUtils.randFloatSpread(2));starCoords[i*3]=radius*Math.sin(phi)*Math.cos(theta);starCoords[i*3+1]=radius*Math.cos(phi);starCoords[i*3+2]=radius*Math.sin(phi)*Math.sin(theta)}
starsGeometry.setAttribute('position',new THREE.BufferAttribute(starCoords,3));
const stars=new THREE.Points(starsGeometry,new THREE.PointsMaterial({color:0x6799d1,size:.012,transparent:true,opacity:.8,sizeAttenuation:true}));scene.add(stars);

const orbitGroup=new THREE.Group();scene.add(orbitGroup);
const orbitLines=[];
for(const [rx,rz,tilt,color] of [[1.29,1.06,.12,0x315988],[1.37,1.14,-.34,0x3a6691],[1.2,1.29,.52,0x4d608a]]){
  const points=[];for(let i=0;i<=220;i++){const a=i/220*Math.PI*2;points.push(new THREE.Vector3(Math.cos(a)*rx,Math.sin(a)*rz,0))}
  const geometry=new THREE.BufferGeometry().setFromPoints(points);const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity:.24}));line.rotation.x=tilt;line.rotation.y=.18;orbitGroup.add(line);orbitLines.push(line)
}
const orbitDots=[0xf3c84e,0x78b0ed,0xf19f70].map(color=>{const mesh=new THREE.Mesh(new THREE.SphereGeometry(.024,14,14),new THREE.MeshBasicMaterial({color}));scene.add(mesh);return mesh});
const markerGroup=new THREE.Group();earthGroup.add(markerGroup);
const tripPinGroup=new THREE.Group();earthGroup.add(tripPinGroup);
const tripPinTexture=makeTripPinTexture();
const tripLocations=(window.RAHISHO_UPCOMING_TRIPS||[]).map(trip=>({id:trip.id,lon:trip.coordinates[0],lat:trip.coordinates[1]}));
function rebuildTripPins(){tripPinGroup.clear();tripLocations.forEach(trip=>{const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tripPinTexture,transparent:true,depthTest:true,depthWrite:false,side:THREE.DoubleSide}));sprite.position.copy(geoPosition(trip.lon,trip.lat,1.045));sprite.scale.set(.105,.15,1);sprite.userData.tripId=trip.id;tripPinGroup.add(sprite)})}
function makeTripPinTexture(){const c=document.createElement('canvas');c.width=64;c.height=80;const x=c.getContext('2d');x.shadowColor='#611b22';x.shadowBlur=5;x.fillStyle='#d84142';x.beginPath();x.moveTo(32,76);x.bezierCurveTo(27,65,7,45,7,27);x.arc(32,27,25,Math.PI,0);x.bezierCurveTo(57,45,37,65,32,76);x.closePath();x.fill();x.shadowBlur=0;x.fillStyle='#fff';x.beginPath();x.arc(32,27,9,0,Math.PI*2);x.fill();const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return texture}
const markerLocations={TUR:[35,39],ITA:[12.5,42.5],FRA:[2,47],GEO:[44.8,42],ESP:[-3.7,40],ARE:[54,24],ARM:[45,40],THA:[101,16],DEU:[10,51],GRC:[22,39],AZE:[47.5,40.5],IRQ:[44,33],NLD:[5.3,52],PRT:[-8,39.5],CHE:[8,47],RUS:[37,56],EGY:[30,27],IND:[78,21],JPN:[138,37],USA:[-99,39]};
function geoPosition(lon,lat,r=1.014){const phi=(90-lat)*Math.PI/180,theta=((lon+longitudeOffset+360)%360)*Math.PI/180;return new THREE.Vector3(-r*Math.sin(phi)*Math.cos(theta),r*Math.cos(phi),r*Math.sin(phi)*Math.sin(theta))}
function rebuildMarkers(){markerGroup.clear();for(const id of visited){const loc=markerLocations[id];if(!loc)continue;const pin=new THREE.Mesh(new THREE.SphereGeometry(.009,10,10),new THREE.MeshBasicMaterial({color:0xffd75e}));pin.position.copy(geoPosition(loc[0],loc[1],1.012));markerGroup.add(pin)}}

function makeGlow(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const radial=g.createRadialGradient(64,64,8,64,64,63);radial.addColorStop(0,'rgba(38,113,191,.25)');radial.addColorStop(.55,'rgba(30,91,169,.1)');radial.addColorStop(1,'rgba(18,54,110,0)');g.fillStyle=radial;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}
function rotatedPoint(lon,lat){
  const a=(lon+longitudeOffset)*Math.PI/180,p=lat*Math.PI/180,c=Math.cos(p),x=-c*Math.cos(a),y=Math.sin(p),z=c*Math.sin(a),cx=Math.cos(earthGroup.rotation.x),sx=Math.sin(earthGroup.rotation.x),cy=Math.cos(earthGroup.rotation.y),sy=Math.sin(earthGroup.rotation.y);
  const y1=y*cx-z*sx,z1=y*sx+z*cx;return{x:x*cy+z1*sy,y:y1,z:-x*sy+z1*cy};
}
function drawFallbackGlobe(){
  if(!fallbackCtx||performance.now()-fallbackLastFrame<32)return;fallbackLastFrame=performance.now();
  const rect=host.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),ctx=fallbackCtx,cx=w/2,cy=h/2,r=Math.max(30,Math.min(w*.43,h*.43)*(3.45/camera.position.z));
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#071428');sky.addColorStop(.5,'#0b1e38');sky.addColorStop(1,'#061326');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(cx,cy,r*.72,cx,cy,r*1.35);glow.addColorStop(0,'rgba(53,143,218,.24)');glow.addColorStop(1,'rgba(25,87,160,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  const sphere=ctx.createRadialGradient(cx-r*.35,cy-r*.38,r*.04,cx,cy,r);sphere.addColorStop(0,'#173e58');sphere.addColorStop(.72,'#0b263e');sphere.addColorStop(1,'#061326');ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle=sphere;ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();
  for(const feature of features){
    const selected=visited.has(feature.id);ctx.fillStyle=selected?'rgba(242,140,40,.78)':'rgba(27,67,89,.16)';ctx.strokeStyle=selected?'#ffb35e':'rgba(235,240,229,.5)';ctx.lineWidth=selected?1.9:.8;ctx.shadowColor=selected?'#ff8a24':'transparent';ctx.shadowBlur=selected?8:0;
    for(const polygon of geometryPolygons(feature.geometry||{})){
      const ring=polygon[0];if(!ring?.length)continue;const projected=ring.map(([lon,lat])=>rotatedPoint(lon,lat));if(projected.reduce((sum,p)=>sum+p.z,0)/projected.length<-.12)continue;
      ctx.beginPath();let active=false;for(let i=0;i<projected.length;i++){const p=projected[i];if(p.z>.015){const x=cx+p.x*r,y=cy-p.y*r;if(!active){ctx.moveTo(x,y);active=true}else ctx.lineTo(x,y)}else active=false}ctx.closePath();ctx.fill();ctx.stroke();
    }
  }
  ctx.restore();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.strokeStyle='rgba(124,201,245,.8)';ctx.lineWidth=1.5;ctx.shadowColor='#61c4ff';ctx.shadowBlur=15;ctx.stroke();ctx.shadowBlur=0;
  tripLocations.forEach(trip=>{const p=rotatedPoint(trip.lon,trip.lat);if(p.z<.04)return;const x=cx+p.x*r,y=cy-p.y*r;drawTripPin(ctx,x,y,Math.max(12,r*.075))});
}
function drawTripPin(ctx,x,y,size){ctx.save();ctx.translate(x,y);ctx.scale(size/32,size/32);ctx.shadowColor='#38131999';ctx.shadowBlur=5;ctx.fillStyle='#d84142';ctx.beginPath();ctx.moveTo(0,30);ctx.bezierCurveTo(-3,22,-17,9,-17,-4);ctx.arc(0,-4,17,Math.PI,0);ctx.bezierCurveTo(17,9,3,22,0,30);ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-4,6,0,Math.PI*2);ctx.fill();ctx.restore()}
function mapX(lon){return (((lon+longitudeOffset+3600)%360)/360)*width}
function ringPath(target,ring,offset){if(!ring?.length)return;const pts=ring.map(([lon,lat])=>[mapX(lon),((90-lat)/180)*height]);for(let i=1;i<pts.length;i++){const prev=pts[i-1][0],cur=pts[i][0];if(cur-prev>.5*width)for(let j=i;j<pts.length;j++)pts[j][0]-=width;else if(prev-cur>.5*width)for(let j=i;j<pts.length;j++)pts[j][0]+=width}target.moveTo(pts[0][0]+offset,pts[0][1]);for(let i=1;i<pts.length;i++)target.lineTo(pts[i][0]+offset,pts[i][1]);target.closePath()}
function geometryPolygons(geometry){return geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates}
const LAND_PALETTE=['#d9b77d','#d58d70','#91ad98','#e7c77f','#b7a4c7','#c5a77e','#83a9a0','#e3a18a'];
function landColor(feature){const key=String(feature.id||feature.properties?.name||'land');let hash=0;for(let i=0;i<key.length;i++)hash=(hash*31+key.charCodeAt(i))|0;return LAND_PALETTE[Math.abs(hash)%LAND_PALETTE.length]}
function drawFeature(feature,selected){
  for(const polygon of geometryPolygons(feature.geometry||{}))for(const shift of [-width,0,width]){
    const path=new Path2D();for(const ring of polygon){const temp=new Path2D();ringPath(temp,ring,shift);path.addPath(temp)}
    if(selected){
      ctx.save();ctx.fillStyle='rgba(242,140,40,.72)';ctx.fill(path,'evenodd');
      ctx.shadowColor='#ff8a24';ctx.shadowBlur=18;ctx.strokeStyle='#ff9b35';ctx.lineWidth=3.2;ctx.stroke(path);
      ctx.shadowBlur=0;ctx.strokeStyle='rgba(255,247,230,.98)';ctx.lineWidth=1.35;ctx.stroke(path);ctx.restore();
    }else{
      ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='rgba(235,240,229,.48)';ctx.lineWidth=.72;ctx.stroke(path);ctx.restore();
    }
  }
}
function renderMap(){
  ctx.clearRect(0,0,width,height);
  for(const feature of features)drawFeature(feature,visited.has(feature.id));
  mapTexture.needsUpdate=true;
}
function pointInRing(point,ring){let inside=false;const [lon,lat]=point;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  let xi=ring[i][0],xj=ring[j][0];while(xi-lon>180)xi-=360;while(xi-lon< -180)xi+=360;while(xj-lon>180)xj-=360;while(xj-lon< -180)xj+=360;
  const yi=ring[i][1],yj=ring[j][1];const crosses=((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi||1e-9)+xi);if(crosses)inside=!inside
}return inside}
function featureContains(feature,lon,lat){return geometryPolygons(feature.geometry||{}).some(poly=>pointInRing([lon,lat],poly[0])&&!poly.slice(1).some(r=>pointInRing([lon,lat],r)))}
function countryAt(event){
  const rect=renderer.domElement.getBoundingClientRect();
  if(!webglAvailable){const r=Math.max(30,Math.min(rect.width*.43,rect.height*.43)*(3.45/camera.position.z)),x=(event.clientX-rect.left-rect.width/2)/r,y=-(event.clientY-rect.top-rect.height/2)/r;if(x*x+y*y>1)return null;const z=Math.sqrt(1-x*x-y*y),cx=Math.cos(earthGroup.rotation.y),sx=Math.sin(earthGroup.rotation.y),x1=x*cx-z*sx,z1=x*sx+z*cx,cy=Math.cos(earthGroup.rotation.x),sy=Math.sin(earthGroup.rotation.x),y1=y*cy+z1*sy,z2=-y*sy+z1*cy,lon=((Math.atan2(z2,-x1)*180/Math.PI-longitudeOffset+540)%360)-180,lat=Math.asin(THREE.MathUtils.clamp(y1,-1,1))*180/Math.PI;return features.find(f=>featureContains(f,lon,lat))||null}
  mouse.x=((event.clientX-rect.left)/rect.width)*2-1;mouse.y=-((event.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(mouse,camera);const hit=raycaster.intersectObject(earth,false)[0];if(!hit?.uv)return null;const lon=((hit.uv.x*360-longitudeOffset+540)%360)-180,lat=hit.uv.y*180-90;return features.find(f=>featureContains(f,lon,lat))||null
}
const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();
function emitCountry(feature,event){if(!feature)return false;event.stopPropagation();document.dispatchEvent(new CustomEvent('rahisho:country-hit',{detail:{id:feature.id,name:feature.properties?.name||feature.id}}));return true}
function emitTrip(id,event){if(!id)return false;event.stopPropagation();document.dispatchEvent(new CustomEvent('rahisho:trip-hit',{detail:{id}}));return true}
function tripAt(event){if(!webglAvailable){const rect=renderer.domElement.getBoundingClientRect(),r=Math.max(30,Math.min(rect.width*.43,rect.height*.43)*(3.45/camera.position.z)),cx=rect.width/2,cy=rect.height/2;for(const trip of tripLocations){const p=rotatedPoint(trip.lon,trip.lat);if(p.z<.04)continue;const x=cx+p.x*r,y=cy-p.y*r;if(Math.hypot(event.clientX-rect.left-x,event.clientY-rect.top-(y-r*.035))<Math.max(15,r*.09))return trip.id}return null}
  const rect=renderer.domElement.getBoundingClientRect();mouse.x=((event.clientX-rect.left)/rect.width)*2-1;mouse.y=-((event.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(mouse,camera);return raycaster.intersectObjects(tripPinGroup.children,false)[0]?.object.userData.tripId||null
}
renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;dragged=false;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId)});
renderer.domElement.addEventListener('pointermove',e=>{if(dragging){const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>4)dragged=true;earthGroup.rotation.y+=dx*.004;earthGroup.rotation.x=THREE.MathUtils.clamp(earthGroup.rotation.x+dy*.003,-.75,.75);lastX=e.clientX;lastY=e.clientY;return}if(performance.now()-lastHoverAt<70)return;lastHoverAt=performance.now();const trip=tripAt(e);const feature=trip?null:countryAt(e);hovered=feature;renderer.domElement.style.cursor=trip||feature?'pointer':'grab'});
renderer.domElement.addEventListener('pointerup',e=>{dragging=false;renderer.domElement.releasePointerCapture(e.pointerId)});
renderer.domElement.addEventListener('click',e=>{if(dragged){dragged=false;return}if(emitTrip(tripAt(e),e))return;emitCountry(countryAt(e),e)});
renderer.domElement.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();document.getElementById('globe-wrap').click()}});
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();camera.position.z=THREE.MathUtils.clamp(camera.position.z+e.deltaY*.0014,2.5,4.7)},{passive:false});
document.addEventListener('rahisho:state',event=>{visited=new Set(event.detail?.countries||[]);rebuildMarkers();rebuildTripPins();renderMap();fallbackLastFrame=0;renderer.render(scene,camera)});
document.addEventListener('rahisho:country-confirmed',event=>{const id=event.detail?.id;if(!id)return;visited.add(id);rebuildMarkers();renderMap();fallbackLastFrame=0;renderer.render(scene,camera)});
document.addEventListener('rahisho:rotate',()=>{spinBoost=.055});
window.addEventListener('resize',resize);
const observer=new ResizeObserver(resize);observer.observe(host);
function resize(){const rect=host.getBoundingClientRect();const w=Math.max(1,rect.width),h=Math.max(1,rect.height);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
let start=performance.now();function animate(now){requestAnimationFrame(animate);if(!dragging)earthGroup.rotation.y+=.00023+spinBoost;spinBoost*=.94;if(spinBoost<.0001)spinBoost=0;const t=(now-start)*.00009;orbitLines.forEach((line,i)=>{const dot=orbitDots[i];const angle=(t*(i%2?-.8:1)+i*.38)%(Math.PI*2);const rx=[1.29,1.37,1.2][i],rz=[1.06,1.14,1.29][i];const p=new THREE.Vector3(Math.cos(angle)*rx,Math.sin(angle)*rz,0);p.applyEuler(line.rotation);dot.position.copy(p)});renderer.render(scene,camera)}
async function init(){
  try{
    const response=await fetch('./countries.geojson?v=20261120d');if(!response.ok)throw new Error('country data unavailable');const data=await response.json();
    features=data.features||[];document.dispatchEvent(new CustomEvent('rahisho:world-ready',{detail:features}));renderMap();rebuildMarkers();rebuildTripPins();resize();requestAnimationFrame(animate)
  }
  catch(error){host.innerHTML='<div class="earth-error">داده‌های نقشه بارگذاری نشد. صفحه را تازه‌سازی کن.</div>';console.error(error)}
}
init();
