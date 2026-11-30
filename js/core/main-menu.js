(function(){
  'use strict';

  const STORE=window.KeynlockSaveStore;
  const SAVE_KEY='keynlockSaveSlots';
  const STARTED_KEY='keynlockGameStarted';
  const SESSION_KEY='keynlockSessionActive';
  const PENDING_KEY='keynlockPendingStart';
  const REDUCE_MOTION_KEY='keynlockReduceMotion';
  const PRESERVED_ON_NEW=new Set([
    SAVE_KEY,
    'keynlockTrainingDisabled',
    'keynlockHideHints',
    'keynlockMusicVolume',
    'keynlockSoundVolume',
    REDUCE_MOTION_KEY,
    'lockpickGameCatalogOverrides',
    'keynlockRecentlyOpenedGames'
  ]);
  window.KeynlockTutorialPreferences={
    get enabled(){return STORE.getItem('keynlockTrainingDisabled')!=='1';},
    get hints(){return STORE.getItem('keynlockHideHints')!=='1';}
  };
  function syncTutorialPreferences(){
    document.querySelector('#mainMenuTraining').checked=window.KeynlockTutorialPreferences.enabled;
    document.querySelectorAll('[data-hide-hints]').forEach(input=>input.checked=!window.KeynlockTutorialPreferences.hints);
  }
  document.addEventListener('change',event=>{
    if(event.target.id==='mainMenuTraining')STORE.setItem('keynlockTrainingDisabled',event.target.checked?'0':'1');
    else if(event.target.matches('[data-hide-hints]'))STORE.setItem('keynlockHideHints',event.target.checked?'1':'0');
    else return;
    syncTutorialPreferences();window.dispatchEvent(new Event('keynlock-tutorial-preferences'));
  });
  window.addEventListener('keynlock-tutorial-preferences',syncTutorialPreferences);
  syncTutorialPreferences();
  const loader=document.querySelector('#bootLoader');
  const menu=document.querySelector('#mainMenu');
  const slotPanel=document.querySelector('#mainMenuSlots');
  const slotTitle=document.querySelector('#mainMenuSlotsTitle');
  const slotList=document.querySelector('#mainMenuSlotList');
  const settingsPanel=document.querySelector('#mainMenuSettingsPanel');
  const continueButton=document.querySelector('#mainMenuContinue');
  const newButton=document.querySelector('#mainMenuNew');
  const saveButton=document.querySelector('#mainMenuSave');
  const backButton=document.querySelector('#mainMenuBack');
  const settingsButton=document.querySelector('#mainMenuSettings');
  const music=document.querySelector('#mainMenuMusicVolume');
  const musicValue=document.querySelector('#mainMenuMusicVolumeValue');
  const sound=document.querySelector('#mainMenuSoundVolume');
  const soundValue=document.querySelector('#mainMenuSoundVolumeValue');
  const reduceMotion=document.querySelector('#mainMenuReduceMotion');
  let ready=false;
  let slotMode='load';
  let openedAt=0;
  let menuMotion, motionLoading, changingMenu=false, selectedButton;

  function activateBackdrop(){
    loader?.classList.add('marblingMenu');
    loader?.setAttribute('aria-label','Главное меню KEYNLOCK');
    if(menuMotion){
      menuMotion.activate();
    }else if(!motionLoading){
      motionLoading=import('../modules/main-menu-marbling.mjs')
        .then(({createMenuMotion})=>{
          menuMotion=createMenuMotion(loader);
          if(document.body.classList.contains('main-menu-open'))menuMotion.activate();
        })
        .catch(()=>{});
    }
  }

  async function moveThroughMenu(trigger,forward,action){
    if(changingMenu)return;
    changingMenu=true;
    try{
      if(menuMotion)await menuMotion.move(trigger,forward,action);
      else await action();
    }finally{
      changingMenu=false;
    }
  }

  function backToMenu(trigger){
    return moveThroughMenu(trigger,false,()=>showRoot(selectedButton));
  }

  function readSlots(){
    try{
      const parsed=STORE.getJSON(SAVE_KEY,[]);
      return Array.from({length:3},(_,index)=>parsed[index]||null);
    }catch(_){ return [null,null,null]; }
  }

  function writeSlots(slots){
    STORE.setJSON(SAVE_KEY,slots);
  }

  function isGameKey(key){
    return (key.startsWith('lockpick')||key.startsWith('keynlock'))&&!PRESERVED_ON_NEW.has(key);
  }

  function gameSnapshot(){
    const state={};
    STORE.keys().filter(isGameKey).forEach(key=>{state[key]=STORE.getItem(key);});
    state[STARTED_KEY]='1';
    return state;
  }

  function hasProgress(){
    if(STORE.getItem(STARTED_KEY)==='1')return true;
    return ['lockpickBalance','keynlockResources','lockpickMissions','lockpickMissionsDone','lockpickMapLocation']
      .some(key=>STORE.getItem(key)!==null);
  }

  function applyMotionSetting(){
    const reduced=STORE.getItem(REDUCE_MOTION_KEY)==='1';
    document.documentElement.classList.toggle('reduce-motion',reduced);
    if(reduceMotion)reduceMotion.checked=reduced;
  }

  function syncButtons(){
    const active=sessionStorage.getItem(SESSION_KEY)==='1';
    const resumable=hasProgress();
    if(continueButton){continueButton.disabled=!resumable;continueButton.classList.toggle('mainMenuPrimary',resumable);}
    newButton?.classList.toggle('mainMenuPrimary',!resumable);
    if(saveButton)saveButton.disabled=!active;
  }

  function showRoot(focusTarget){
    loader?.classList.remove('mainMenuCloseup','mainMenuSettingsCloseup');
    if(menu)menu.hidden=false;
    if(backButton)backButton.hidden=true;
    if(slotPanel)slotPanel.hidden=true;
    if(settingsPanel)settingsPanel.hidden=true;
    syncButtons();
    const focus=focusTarget&&!focusTarget.disabled?focusTarget:continueButton?.disabled?newButton:continueButton;
    focus?.focus({preventScroll:true});
  }

  function hideMenu(){
    if(!ready)return;
    STORE.setItem(STARTED_KEY,'1');
    sessionStorage.setItem(SESSION_KEY,'1');
    document.body.classList.remove('assets-loading','main-menu-open');
    loader?.classList.add('bootLoaderHidden');
    window.dispatchEvent(new CustomEvent('keynlock:play'));
    const finish=()=>{
      if(loader?.classList.contains('bootLoaderHidden')){
        loader.hidden=true;
        loader.classList.remove('marblingMenu','mainMenuCloseup','mainMenuSettingsCloseup');
        menuMotion?.deactivate();
      }
    };
    loader?.addEventListener('transitionend',finish,{once:true});
    setTimeout(finish,550);
  }

  function openMenu(){
    if(!ready||!loader)return;
    loader.hidden=false;
    loader.classList.remove('bootLoaderHidden');
    document.body.classList.add('assets-loading','main-menu-open');
    openedAt=performance.now();
    selectedButton=undefined;
    showRoot();
    activateBackdrop();
  }

  function resetGameState(){
    STORE.keys().filter(isGameKey).forEach(key=>STORE.removeItem(key));
  }

  async function startNewGame(event){
    if(changingMenu)return;
    const trigger=event.currentTarget;
    if(hasProgress()&&!await window.KeynlockDialogs.confirm('Начать новую игру?','Текущий прогресс будет сброшен. Сохранения в слотах останутся доступны.'))return;
    await moveThroughMenu(trigger,true,()=>{
      resetGameState();
      sessionStorage.setItem(PENDING_KEY,'new');
      sessionStorage.setItem(SESSION_KEY,'1');
      location.reload();
    });
  }

  function renderSlots(mode){
    loader?.classList.add('mainMenuCloseup');
    loader?.classList.remove('mainMenuSettingsCloseup');
    slotMode=mode;
    if(backButton)backButton.hidden=false;
    if(settingsPanel)settingsPanel.hidden=true;
    if(slotPanel)slotPanel.hidden=false;
    if(slotTitle)slotTitle.textContent=mode==='save'?'Сохранить игру':'Загрузить игру';
    if(!slotList)return;
    const slots=readSlots();
    slotList.replaceChildren();
    slots.forEach((slot,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='mainMenuSlot';
      button.dataset.slot=String(index);
      button.disabled=mode==='load'&&!slot;
      const date=slot?.savedAt?new Date(slot.savedAt):null;
      const stamp=date&&!Number.isNaN(date.valueOf())?date.toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}):'';
      const coins=Number(slot?.summary?.coins)||0;
      const title=document.createElement('strong'),time=document.createElement('time'),summary=document.createElement('small');
      title.textContent=`Слот ${index+1}`;time.textContent=stamp;
      summary.textContent=slot?`${slot.summary?.place||'Кийенлок'} · ${coins} монет`:'Пустой слот';
      button.append(title,time,summary);
      slotList.appendChild(button);
    });
    backButton?.focus({preventScroll:true});
  }

  async function saveToSlot(index){
    const slots=readSlots();
    if(slots[index]&&!await window.KeynlockDialogs.confirm(`Перезаписать слот ${index+1}?`,'Предыдущее сохранение в этом слоте будет заменено текущим прогрессом.','Сохранить'))return;
    const place=STORE.getItem('lockpickMapLocation')||'lair';
    slots[index]={
      version:1,
      savedAt:new Date().toISOString(),
      summary:{place:place==='lair'?'Логово':place,coins:Number(STORE.getItem('lockpickBalance'))||0},
      state:gameSnapshot()
    };
    writeSlots(slots);
    renderSlots('save');
  }

  function loadFromSlot(index){
    const slot=readSlots()[index];
    if(!slot?.state)return;
    if(!STORE.persistent){window.toast?.('Слот хранится только в этой вкладке. Сначала восстанови сохранение или скачай копию.');return;}
    const before=STORE.snapshot(isGameKey);
    resetGameState();
    STORE.restore(slot.state);
    if(!STORE.persistent){
      STORE.restore(before,{clear:isGameKey});
      window.toast?.('Не удалось записать загружаемый слот. Текущий прогресс сохранён в этой вкладке.');
      return;
    }
    sessionStorage.setItem(PENDING_KEY,'load');
    sessionStorage.setItem(SESSION_KEY,'1');
    location.reload();
  }

  function openSettings(){
    loader?.classList.add('mainMenuCloseup','mainMenuSettingsCloseup');
    if(backButton)backButton.hidden=false;
    if(slotPanel)slotPanel.hidden=true;
    if(settingsPanel)settingsPanel.hidden=false;
    const value=window.KeynlockAudio?.getMusicVolume?.() ?? Number(STORE.getItem('keynlockMusicVolume')||28);
    if(music)music.value=String(value);
    if(musicValue)musicValue.value=`${value}%`;
    const effects=window.KeynlockAudio?.getSoundVolume?.()??100;
    if(sound)sound.value=String(effects);
    if(soundValue)soundValue.value=`${effects}%`;
    applyMotionSetting();
    music?.focus({preventScroll:true});
  }

  document.querySelector('#mainMenuNew')?.addEventListener('click',startNewGame);
  const selectMenu=(event,action)=>{
    if(changingMenu)return;
    selectedButton=event.currentTarget;
    return moveThroughMenu(selectedButton,true,action);
  };
  continueButton?.addEventListener('click',event=>selectMenu(event,hideMenu));
  saveButton?.addEventListener('click',event=>selectMenu(event,()=>renderSlots('save')));
  document.querySelector('#mainMenuLoad')?.addEventListener('click',event=>selectMenu(event,()=>renderSlots('load')));
  settingsButton?.addEventListener('click',event=>selectMenu(event,openSettings));
  document.querySelector('#gameSettingsButton')?.addEventListener('click',()=>{openMenu();openSettings();});
  backButton?.addEventListener('click',()=>backToMenu(backButton));
  slotList?.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-slot]');
    if(!button)return;
    const index=Number(button.dataset.slot);
    if(slotMode==='save')saveToSlot(index);else loadFromSlot(index);
  });
  music?.addEventListener('input',()=>{
    const value=window.KeynlockAudio?.setMusicVolume?.(Number(music.value)/100)??Number(music.value);
    STORE.setItem('keynlockMusicVolume',String(value));
    if(musicValue)musicValue.value=`${value}%`;
  });
  window.addEventListener('keynlock-music-volume-change',event=>{
    const value=event.detail.volume;
    if(music)music.value=String(value);
    if(musicValue)musicValue.value=`${value}%`;
  });
  sound?.addEventListener('input',()=>{
    window.KeynlockAudio?.setSoundVolume(Number(sound.value)/100);
  });
  window.addEventListener('keynlock-sound-volume-change',event=>{
    const value=event.detail.volume;
    if(sound)sound.value=String(value);
    if(soundValue)soundValue.value=`${value}%`;
  });
  reduceMotion?.addEventListener('change',()=>{
    STORE.setItem(REDUCE_MOTION_KEY,reduceMotion.checked?'1':'0');
    applyMotionSetting();
    menuMotion?.syncMotion();
  });
  addEventListener('keydown',event=>{
    if(event.code!=='Escape'||document.body.classList.contains('campaign-open'))return;
    if(document.body.classList.contains('main-menu-open')){
      event.preventDefault();
      event.stopImmediatePropagation();
      if(changingMenu||performance.now()-openedAt<300)return;
      if(backButton&&!backButton.hidden){
        backToMenu(backButton);
      }else if(sessionStorage.getItem(SESSION_KEY)==='1')hideMenu();
      else showRoot();
      return;
    }
    const blocked=['lair-open','map-open','prototype-mechanic-open','game-settings-open','game-defeat'];
    if(blocked.some(name=>document.body.classList.contains(name)))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openMenu();
  },true);

  applyMotionSetting();
  window.KeynlockMainMenu={
    assetsReady(){
      ready=true;
      showRoot();
      const pending=sessionStorage.getItem(PENDING_KEY);
      if(pending){
        sessionStorage.removeItem(PENDING_KEY);
        hideMenu();
      }else{
        document.body.classList.add('main-menu-open');
        activateBackdrop();
      }
    },
    open:openMenu
  };
})();
