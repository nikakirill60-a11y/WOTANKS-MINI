// No video request on first paint. The standalone game ZIP does not require the separate film.
(() => {
  const el=id=>document.getElementById(id), dialog=el('film-screen'), video=el('film-player'), file=el('film-local'), hint=el('film-hint');
  let blob;
  function play(src) {video.hidden=false; video.src=src; video.play().catch(()=>{});}
  el('entry-film').onclick=()=>{
    dialog.showModal();
    if(location.protocol==='file:')hint.textContent='В автономной сборке выберите файл CITY-TANKS-1.6-TRAILER.mp4. Видео откроется здесь, без сети.';
    else {hint.textContent=''; play('CITY-TANKS-1.6-TRAILER.mp4');}
  };
  el('entry-film').disabled=false;
  video.onerror=()=>{if(dialog.open){video.hidden=true;hint.textContent='Не удалось воспроизвести фильм. Выберите отдельный MP4 трейлера ниже.';}};
  file.onchange=()=>{if(file.files[0]){if(blob)URL.revokeObjectURL(blob);blob=URL.createObjectURL(file.files[0]);hint.textContent='';play(blob);}};
  dialog.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load();video.hidden=true;if(blob)URL.revokeObjectURL(blob);blob=null;file.value='';});
})();
