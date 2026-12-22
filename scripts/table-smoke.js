async function table(page) {
  const base = new URL(page.url()).origin;
  const api = async (method, data) => {
    const r = await page.request.post(base+"/api/"+method,{headers:{"X-Imposter-Dev":"1"},data});
    const value = await r.json();
    if (!r.ok()) throw Error(method+" "+value.error);
    return value;
  };
  const path = "output/playwright/v2/";
  const capture = async name => {
    await page.waitForTimeout(420);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow "+name);
    await page.screenshot({path:path+name+".png"});
  };
  const rate = () => page.evaluate(()=>new Promise(resolve=>{
    const frames=[];
    function sample(time) {
      frames.push(time);
      if (time-frames[0]<2500) requestAnimationFrame(sample);
      else resolve(Math.round(10000*(frames.length-1)/(time-frames[0]))/10);
    }
    requestAnimationFrame(sample);
  }));
  const rates=[];
  for(const [size,width,escape] of [[6,390,false],[4,360,true],[12,320,false],[3,320,true]]) {
    const party = await api("create",{player:"Ana",name:"Friday at Rico’s",wifi:"Home Wi-Fi"});
    const all = [party];
    const state = s => api("state",{session_id:s.session_id});
    const act = async (s,kind,value=null) => api("action",{session_id:s.session_id,action:{id:crypto.randomUUID(),kind,value,round_id:(await state(s)).round_id}});
    const wait = async phase=>{
      for(let i=0;i<120;i++){
        const v=await state(party);
        if(v.phase===phase)return v;
        await page.waitForTimeout(120);
      }
      throw Error("Waiting for "+phase+" got "+(await state(party)).phase);
    };
    let beat, guest;
    const showGuest = async (session,name,selector)=>{
      if(!guest) {
        guest=await page.context().newPage();
        await guest.setViewportSize({width:360,height:740});
        await guest.goto(base+"/");
      }
      await guest.evaluate(data=>sessionStorage.setItem("imposter.session.v1",JSON.stringify(data)),session);
      await guest.reload();
      await guest.locator(selector).first().waitFor();
      await guest.waitForTimeout(550);
      if(await guest.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error("Overflow "+name);
      await guest.screenshot({path:path+name+".png"});
      await guest.close();
      guest=null;
    };
    try {
      for(const player of ["Jo","Rico","Mae","Theo","Lin","Kim","Gil","Fran","Ben","Ali","Sam"].slice(0,size-1))
        all.push(await api("join",{invitation:party.credentials.native_invitation,player}));
      beat=setInterval(()=>all.slice(1).forEach(s=>state(s).catch(()=>{})),1000);
      await page.setViewportSize({width,height:width===320?640:800});
      await page.evaluate(data=>sessionStorage.setItem("imposter.session.v1",JSON.stringify(data)),party);
      await page.goto(base+"/");
      await page.locator(".v2-seat-box").first().waitFor();
      await capture("08-lobby-host-"+size);
      if(size===6) {
        rates.push(["lobby",await rate()]);
        for(const [name,file] of [["Settings","09-settings"],["Players","26-players"],["How to play","27-help"]]) {
          await page.getByRole("button",{name,exact:true}).first().click();
          await page.getByRole("dialog").waitFor();
          await capture(file);
          await page.keyboard.press("Escape");
          await page.getByRole("dialog").waitFor({state:"hidden"});
        }
      }
      if(size>6||size===3)continue;
      for(const s of all.slice(1))await act(s,"ready",true);
      if(size===6) {
        await showGuest(all[1],"08-lobby",".screen-lobby .v2-app");
        await act(party,"power_cards",true);
        await act(party,"dev_cards",{points:5});
        await act(party,"random_rules",true);
      }
      await page.getByRole("button",{name:/Start the session/}).click();
      if(size===6){
        await page.locator(".v2-rule-face").waitFor();
        await capture("12-rule-reveal");
      }
      const ballot=await wait("topic_voting");
      const choice=ballot.topic_vote.available_topics[0];
      const topic=(await api("catalog",{})).find(t=>t.id===choice).name;
      await page.getByRole("button",{name:topic,exact:true}).waitFor();
      await capture("10-topic-vote");
      await page.getByRole("button",{name:topic,exact:true}).click();
      await page.getByRole("button",{name:"Lock my votes"}).click();
      for(const s of all.slice(1))await act(s,"topic_vote",[choice]);
      await wait("topic_chosen");
      await page.waitForTimeout(700);
      await capture("11-topic-chosen");
      if(size===6){
        await wait("draw");
        await showGuest(all[1],"13-draw",".v2-tray-static");
        await page.getByRole("button",{name:"Draw · 2 points"}).click();
        await page.getByRole("button",{name:"Tap the card to reveal it"}).click();
        await capture("13-draw-host");
        await page.getByRole("button",{name:"Continue",exact:true}).click();
        for(const s of all.slice(1))await act(s,"skip_draw");
      }
      await wait("roles");
      const views=await Promise.all(all.map(state));
      const ids=views.map(v=>v.my_id);
      const imp=views.find(v=>v.private_role.imposter).my_id;
      await page.getByRole("button",{name:"Reveal my role"}).click();
      await capture("14-role-reveal-"+size);
      await page.getByRole("button",{name:/^See my/}).click();
      await page.getByRole("button",{name:"Hide & ready"}).click();
      for(const s of all.slice(1))await act(s,"role_ready");
      await wait("discussion");
      await page.getByText("Who sounds suspicious?").waitFor();
      await capture("15-discussion-host-"+size);
      if(size===6){
        rates.push(["discussion",await rate()]);
        await showGuest(all[1],"15-discussion",".screen-discussion .v2-app");
        await page.locator(".v2-seal").hover();
        await page.mouse.down();
        await page.locator(".v2-peek").waitFor();
        await capture("16-role-peek");
        await page.mouse.up();
        await page.locator(".v2-peek").waitFor({state:"hidden"});
        await page.locator("button.v2-tray-tab").click();
        await capture("17-cards-tray");
        await page.getByRole("button",{name:"Close your cards"}).click();
      }
      const open=page.getByRole("button",{name:"Open the vote"});
      if(await open.isEnabled())throw Error("Opened early");
      for(const s of all.slice(1))await act(s,"vote_ready",true);
      await open.click();
      await wait("voting");
      await page.locator("button.v2-tag-button").first().waitFor();
      await capture("18-voting-"+size);
      for(const [i,s] of all.entries()){
        const role=views[i].private_role;
        const other=ids.filter(id=>id!==ids[i]&&id!==role.cleared_id);
        const innocent=ids.find(id=>id!==imp);
        const target=escape?(ids[i]===innocent?other.find(id=>id!==imp):innocent):role.imposter?other[0]:imp;
        const alt=other.find(id=>id!==target);
        await act(s,"vote",{player_id:target,stake:0,...(role.role==="detective"?{accomplice_id:alt}:role.imposter&&size>=5?{accomplice_id:target,decoy_id:alt}:{})});
      }
      await page.locator(".v2-verdict-figure").waitFor();
      await capture(escape?"21-verdict-escaped":"20-verdict-caught");
      const result=await wait("results");
      if(result.result.escaped!==escape)throw Error("Wrong verdict");
      await page.getByRole("button",{name:"See the room"}).click();
      await page.locator(".rr-list").waitFor();
      await capture("22-results-host-"+size);
      await page.getByRole("button",{name:"Report a rule violation"}).click();
      await capture("23-reports");
      await page.getByRole("button",{name:"Close report"}).click();
      await page.getByRole("button",{name:"Continue",exact:true}).click();
      for(let n=0;n<size;n++){
        const v=await state(party);
        if(v.phase!=="punishment")break;
        // The title reads "Drink or Dare?" when the host is the one choosing.
        await page.locator(".dd").first().waitFor();
        await capture("24-drink-or-dare-host");
        const actor=all.find(s=>s.credentials.player_id===v.punishment.player_id);
        if(n===0)await showGuest(actor,"24-drink-or-dare",".dd-pair");
        await act(actor,"choice","dare");
        await page.getByRole("button",{name:"Swap giver"}).waitFor();
        await capture("24-drink-or-dare-dare");
        await act(actor,"done");
      }
      await page.locator(".v2-standings").waitFor();
      await capture("25-standings-host");
      await showGuest(all[1],"25-standings",".v2-standings");
    } finally {
      clearInterval(beat);
      if(guest) await guest.close();
      await page.evaluate(()=>sessionStorage.clear());
      for(const s of all.reverse())await api("close",{session_id:s.session_id}).catch(()=>{});
      await page.reload();
    }
  }
  return rates;
}
