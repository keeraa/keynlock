import {fadeMapSurface} from './horizon.js';

export function createStreetCarts(T,material,box){
  const rim=new T.TorusGeometry(.29,.049,5,14).rotateY(Math.PI/2);
  const wheelMaterial=new T.MeshLambertMaterial({color:'#5a4b3e'});
  fadeMapSurface(T,wheelMaterial);
  const decks=[];
  const color=new T.Color(),pose=new T.Object3D();

  function add(parent,name){
    const cart=new T.Group();
    cart.name=name;
    const pieces=[
      [0,.53,0,1.03,.13,1.42,'#917152'],
      [0,.34,0,1.24,.12,.14,'#635441'],
      [-.49,.68,.04,.10,.25,1.31,'#8b6950'],
      [.49,.68,.04,.10,.25,1.31,'#8b6950'],
      [-.4,.74,-.89,.09,.11,.71,'#876547'],
      [.4,.74,-.89,.09,.11,.71,'#876547'],
      [-.18,.82,.27,.56,.47,.61,'#b58d58'],
      [.21,.73,-.29,.45,.30,.49,'#ac7d51'],
      [-.18,1.067,.27,.58,.05,.64,'#cca371'],
    ];
    const deck=new T.InstancedMesh(box,material,pieces.length);
    deck.receiveShadow=true;
    for(const [index,[x,y,z,w,h,d,tone]] of pieces.entries()){
      pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.updateMatrix();
      deck.setMatrixAt(index,pose.matrix);
      deck.setColorAt(index,color.set(tone));
    }
    cart.add(deck);
    const wheels=[-.57,.57].map(x=>{
      const wheel=new T.Group();
      wheel.position.set(x,.34,0);
      const ring=new T.Mesh(rim,wheelMaterial);
      ring.receiveShadow=true;
      wheel.add(ring);
      for(const angle of [0,Math.PI/2]){
        const spoke=new T.Mesh(box,wheelMaterial);
        spoke.scale.set(.077,.59,.067);spoke.rotation.x=angle;
        wheel.add(spoke);
      }
      cart.add(wheel);
      return wheel;
    });
    parent.add(cart);
    decks.push(deck);
    return {cart,wheels};
  }

  return {add,dispose(){
    for(const deck of decks)deck.dispose();
    rim.dispose();wheelMaterial.dispose();
  }};
}
