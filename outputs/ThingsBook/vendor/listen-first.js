'use strict';
/* Narration job planning is loaded only on first use. No media is opened.
 * Status files describe rendering; only imported and verified bytes can play. */
(function (root) {
  const finite = Number.isFinite;
  function playbackForJob(job, items, active) {
    // A saved position belongs only to the exact receipt-verified chapter of
    // this job, not an audiobook with a similar title or another voice.
    const matches = item => item?.receipt?.verified === true &&
      item.receipt.narratorId === job.voice.id && item.narration?.jobId === job.id &&
      item.narration.bookId === job.bookId && job.chapters.some(c =>
        c.state === 'ready' && c.index === item.narration.chapterIndex && c.audiobookId === item.id);
    const saved = (items || []).filter(item => matches(item) && finite(item.lastPlayed) && item.lastPlayed > 0)
      .sort((a,b) => b.lastPlayed - a.lastPlayed)[0];
    const item = matches(active) ? active : saved;
    if (!item) return null;
    return {index: item.narration.chapterIndex, seconds: item.position, duration: item.duration, speed: item.speed};
  }

  function listenFirst(chapters, currentIndex, playback, estimate, secondsPerWord, listenWpm) {
    const list = (Array.isArray(chapters) ? chapters : []).map((c,i) => ({
      index: Number.isInteger(c?.index) ? c.index : i, state: c?.state || 'queued',
      words: finite(c?.words) ? Math.max(0,c.words) : 0
    })).sort((a,b) => a.index-b.index);
    const at = Math.max(0,list.findIndex(c => c.index === currentIndex));
    const order = [...list.slice(at), ...list.slice(0,at)];
    let run=0, bufferWords=0;
    for(let i=at; i<list.length && list[i].state==='ready'; i++) {run++; bufferWords+=list[i].words;}
    const pending = order.filter(c=>c.state!=='ready');
    const renders = pending.filter(c=>c.state!=='rendered');
    const imports = pending.filter(c=>c.state==='rendered');
    const next = renders[0], stall=list[at+run], readyCount=list.length-pending.length;
    const canStart=run>0, allReady=list.length>0 && !pending.length;
    const saved = playback?.index === list[at]?.index;
    const known = saved && canStart && finite(playback.duration) && playback.duration>0 &&
      finite(playback.seconds) && playback.seconds>=0 && playback.seconds<=playback.duration &&
      finite(playback.speed) && playback.speed>0;
    const startEstimate=bufferWords/listenWpm;
    // Match the player's resumeAt rule: a position at the end starts over.
    const seconds = known && playback.seconds < playback.duration-2 ? playback.seconds : 0;
    const bufferMinutes=known ? (playback.duration-seconds)/playback.speed/60+
      (bufferWords-list[at].words)/listenWpm : startEstimate;
    // Chapter-start word counts alone are not a prediction of remaining
    // listening time, and a gap needing import has no known delivery pace.
    const keepsUp=known && !!stall && stall.state!=='rendered' && stall.words*secondsPerWord <= bufferMinutes*60;
    const mins=m=>m<1?'under a minute':`about ${Math.round(m)} minute${Math.round(m)===1?'':'s'}`;
    const title=c=>`chapter ${c.index+1}`;
    const action=c=>c.state==='rendered'
      ? `Bring back ${title(c)} and its receipt (status says rendered; not ready here).`
      : `Render ${title(c)} next (${estimate(c.words).label}).`;
    const buffer=known?`${mins(bufferMinutes)} remaining, saved position + estimated following chapters`:
      `${mins(bufferMinutes)} from chapter start, estimate at ${listenWpm} words a minute; actual remaining time unknown`;
    let verdict;
    if(!list.length) verdict='No chapters in this job yet.';
    else if(allReady) verdict='Whole book ready — listen start to finish, no rendering left.';
    else if(!canStart) verdict=`Not startable yet: ${title(list[at])} is not ready. ${action(list[at])}`;
    else {
      verdict=`Ready from ${title(list[at])}: ${run} chapter${run===1?'':'s'} ready in a row (${buffer}).`;
      if(stall) {
        verdict+=` Next gap: ${title(stall)}. ${action(stall)}`;
        if(stall.state!=='rendered') verdict+=known
          ? (keepsUp?' It could fit in the buffer at the measured pace; this is an estimate, not a live guarantee.':' Expect a wait at the measured pace; estimate only.')
          : ' Render ahead; live keep-up is unverified.';
      } else verdict+=' Ready through the end; earlier gaps are separate.';
    }
    if(stall && list.slice(at+run+1).some(c=>c.state==='ready')) verdict+=' Chapters already ready beyond the gap do not extend this buffer.';
    const totalWords=list.reduce((n,c)=>n+c.words,0), readyWords=list.filter(c=>c.state==='ready').reduce((n,c)=>n+c.words,0);
    return {canStart,allReady,readyRun:run,bufferWords,bufferMinutes,bufferKnown:!!known,
      nextIndex:next?.index??null,nextRenderSeconds:next?next.words*secondsPerWord:0,keepsUp:!!keepsUp,
      renderOrder:renders.map(c=>c.index),importOrder:imports.map(c=>c.index),verdict,totalChapters:list.length,
      readyCount,totalWords,readyWords,percentReady:totalWords?Math.round(readyWords/totalWords*100):0,
      remainingRenderSeconds:renders.reduce((n,c)=>n+c.words,0)*secondsPerWord,
      stallChapter:canStart&&stall?stall.index:null,stallAfterMinutes:known&&stall?bufferMinutes:null};
  }
  const api={listenFirst,playbackForJob};
  if(typeof module!=='undefined')module.exports=api;else root.ThingsListenFirst=api;
})(typeof window!=='undefined'?window:null);
