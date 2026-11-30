// Preserve the static colour and depth for a fixed reflected view. Water
// distortion is still evaluated each frame, and moving objects test the same
// depth as they do in a full reflection pass.
export function createMapReflectionCache(T){
  let source,copy,view,changedAt=0,valid=false;
  const transform=new T.Matrix4(),projection=new T.Matrix4();

  function draw({renderer,scene,camera,target,capture,render}){
    const full=()=>capture?.draw?capture.draw(scene,render):render();
    if(!capture)return full();
    const now=performance.now();
    if(view!==capture||!transform.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix)){
      view=capture;
      transform.copy(camera.matrixWorld);
      projection.copy(camera.projectionMatrix);
      changedAt=now;
      valid=false;
    }
    // A new composition on each camera step costs more than a full pass.
    if(now-changedAt<110)return full();
    if(!source){
      const depthTexture=new T.DepthTexture(target.width,target.height,T.UnsignedIntType);
      source=new T.WebGLRenderTarget(target.width,target.height,{type:target.texture.type,depthTexture});
      const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        glslVersion:T.GLSL3,
        uniforms:{image:{value:source.texture},depth:{value:depthTexture}},
        vertexShader:'void main(){gl_Position=vec4(position.xy,0.0,1.0);}',
        fragmentShader:`uniform sampler2D image,depth;
          out vec4 color;
          void main(){
            ivec2 pixel=ivec2(gl_FragCoord.xy);
            color=texelFetch(image,pixel,0);
            gl_FragDepth=texelFetch(depth,pixel,0).r;
          }`,
        depthFunc:T.AlwaysDepth,toneMapped:false,
      }));
      quad.frustumCulled=false;
      const screen=new T.Scene(),screenCamera=new T.Camera();
      screen.add(quad);
      copy={screen,screenCamera,quad};
    }

    function withVisibility(dynamic,drawPass){
      const hidden=[];
      for(const child of scene.children){
        if(!child.visible||child.isLight||Boolean(child.userData.reflectionMotion)===dynamic)continue;
        child.visible=false;
        hidden.push(child);
      }
      try{drawPass();}
      finally{for(const child of hidden)child.visible=true;}
    }

    const autoClear=renderer.autoClear;
    try{
      if(!valid){
        source.viewport.copy(target.viewport);
        source.scissor.copy(target.scissor);
        source.scissorTest=target.scissorTest;
        renderer.setRenderTarget(source);
        renderer.autoClear=true;
        withVisibility(false,full);
        valid=true;
      }
      renderer.setRenderTarget(target);
      renderer.autoClear=false;
      renderer.render(copy.screen,copy.screenCamera);
      withVisibility(true,render);
    }finally{
      renderer.autoClear=autoClear;
      renderer.setRenderTarget(target);
    }
  }

  return {draw,invalidate(){view=undefined;valid=false;},dispose(){
    source?.dispose();
    copy?.quad.geometry.dispose();
    copy?.quad.material.dispose();
  }};
}
