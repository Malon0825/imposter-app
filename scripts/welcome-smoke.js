async function welcome(page) {
  const base = new URL(page.url()).origin;
  const button = (p,name)=>p.getByRole("button",{name,exact:true});
  const capture=async(p,file)=>{
    await p.waitForTimeout(620);
    if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(file+" overflow");
    await p.screenshot({path:"output/playwright/v2/"+file+".png",fullPage:true});
  };
  await page.setViewportSize({width:390,height:844});
  await button(page,"Host party").waitFor();
  // The opening case plays itself; tapping a face settles it.
  for(const [width,height] of [[320,568],[390,844]]) {
    await page.setViewportSize({width,height});
    await page.reload();
    await page.getByText("Tap a face").waitFor();
    await button(page,"Suspect 2").click({timeout:5000});
    await page.getByText(/You caught the Imposter!|Fooled you!/).waitFor();
  }
  await capture(page,"01-home");
  await button(page,"Host party").click();
  await page.getByRole("textbox",{name:"Your name"}).fill("Rico");
  await capture(page,"02-create");
  await button(page,"Continue").click();
  await capture(page,"03-create-connect");
  await button(page,"Create party").click();
  await button(page,"My look").waitFor();
  const session=async p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem("imposter.session.v1")));
  const host=await session(page);
  const link=host.credentials.invitation;
  const p=await page.context().newPage();
  try {
    await p.setViewportSize({width:320,height:640});
    await p.goto(base+"/");
    await button(p,"Join party").click();
    await capture(p,"04-join-scan");
    await button(p,"Enter invitation instead").click();
    await p.getByRole("textbox",{name:"Party invitation"}).fill(link);
    await button(p,"Continue").click();
    await button(p,"Check connection").waitFor();
    await capture(p,"05-join-wifi");
    await button(p,"Check connection").click();
    await button(p,"Join party").click();
    // The installed app draws the camera behind the page, so nothing may paint over it.
    const covered=await p.evaluate(()=>{
      document.documentElement.classList.add("camera-active");
      const solid=[document.documentElement,document.body,...document.querySelectorAll("#root,.app-shell,.screen")]
        .filter(e=>getComputedStyle(e).backgroundColor!=="rgba(0, 0, 0, 0)").map(e=>e.className||e.tagName);
      document.documentElement.classList.remove("camera-active");
      return solid;
    });
    if(covered.length)throw Error("The scanner camera is covered by "+covered.join(", "));
    await p.getByRole("textbox",{name:"Your name"}).fill("Lin");
    const look=(await page.locator(".v2-lobby-buttons img").getAttribute("src")).includes("fan-")?"beret":"fan";
    await button(p,look).click();
    await capture(p,"06-join-you");
    await button(p,"Join party").click();
    await p.locator(".v2-lobby-buttons img[src*='"+look+"-']").waitFor();
    await capture(p,"08-lobby");
    await button(p,"My look").click();
    if(await p.locator(".look-list button:disabled").count()!==1)throw Error("Occupied look available");
    const web=await page.context().newPage();
    await web.setViewportSize({width:360,height:740});
    await web.goto(link);
    await button(web,"Continue in browser").waitFor();
    await capture(web,"07-web-join");
    await web.close();
    return {look,occupied:1};
  } finally {
    for(const tab of [p,page]){
      const data=await session(tab);
      if(data) await page.request.post(base+"/api/close",{headers:{"X-Imposter-Dev":"1"},data:{session_id:data.session_id}});
    }
  }
}
