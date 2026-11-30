export function fitEntranceStairs({x,z,top,width,run,yaw},heightAt){
  const dx=Math.sin(yaw),dz=Math.cos(yaw),rx=dz,rz=-dx;
  const point=(distance,side=0)=>[x+dx*distance+rx*side,z+dz*distance+rz*side];
  const gap=Math.max(0,top-heightAt(...point(run))-.38);
  const flight=run+Math.min(2.6,gap*1.05);
  const landing=Math.min(top-.16,heightAt(...point(flight))+.11);
  const rise=top-landing;
  const count=Math.max(3,Math.min(13,Math.ceil(rise/.24)+1));
  const depth=flight/count;
  return Array.from({length:count},(_,i)=>{
    const w=width*(.82+.18*i/(count-1));
    const tread=top-rise*i/(count-1);
    const bottom=Math.min(tread-.16,...[i*depth,(i+1)*depth].flatMap(distance=>
      [-w/2,0,w/2].map(side=>heightAt(...point(distance,side))-.075)));
    const [x,z]=point((i+.5)*depth);
    return {x,z,top:tread,bottom,w,depth:depth+.016,yaw};
  });
}
