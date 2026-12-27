using Microsoft.Web.WebView2.Core;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace GameStudio;

// --smoke only uses an explicitly marked, disposable profile, mock provider
// availability, a simulated picker and an in-memory release feed. It never
// starts an installer, creates shortcuts or edits the regular desktop profile.
internal sealed class SmokeTransport(string mode = "ok") : HttpMessageHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
    {
        var tag = "v" + (Program.Version.Major + 1) + ".0.0";
        var name = "GameStudio-Setup-" + tag + "-windows-x64.exe";
        var addr = "https://github.com/" + Updates.Repo + "/releases/download/" + tag + "/" + name;
        var bytes = Encoding.UTF8.GetBytes("Offline fixture. This is not an executable.");
        string hash = "sha256:" + Convert.ToHexString(SHA256.HashData(bytes));
        if (request.RequestUri!.AbsoluteUri == Updates.Latest)
        {
            var entry = new {
                tag_name = tag, prerelease = false, draft = false,
                assets = new[] { new { name, size = bytes.Length, state = "uploaded", digest = hash,
                    browser_download_url = mode == "foreign" ? addr.Replace("github.com","example.org") : addr } }
            };
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                { Content = new StringContent(JsonSerializer.Serialize(entry)) });
        }
        if (request.RequestUri.AbsoluteUri != addr) throw new InvalidDataException("Unexpected release request.");
        if (mode == "redirect")
        {
            var redirect = new HttpResponseMessage(HttpStatusCode.Redirect);
            redirect.Headers.Location = new Uri("https://example.org/unknown");
            return Task.FromResult(redirect);
        }
        if (mode == "tampered") bytes[0] ^= 1;
        return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(bytes) });
    }
}

internal static class Smoke
{
    private static async Task WaitAsync(CoreWebView2 core, string condition)
    {
        for (int i = 0; i < 220; i++)
        {
            if (await core.ExecuteScriptAsync("!!(" + condition + ")") == "true") return;
            await Task.Delay(90);
        }
        string context = await core.ExecuteScriptAsync("document.body?.innerText?.slice(0,220)");
        throw new InvalidOperationException("Timed out waiting for " + condition + " " + context);
    }

    internal static async Task RunAsync(CoreWebView2 core, LocalService service)
    {
        using var cancel = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        using var probe = new HttpClient(new HttpClientHandler { UseProxy = false });
        using var denied = await probe.GetAsync(service.Origin + "/", cancel.Token);
        if (denied.StatusCode != HttpStatusCode.Forbidden) throw new Exception("Untrusted local browser was accepted.");
        foreach (var mode in new[] { "foreign", "redirect", "tampered" })
        {
            using var bad = new Updates(new SmokeTransport(mode));
            try
            {
                var next = await bad.CheckAsync(cancel.Token);
                await bad.DownloadAsync(next!, Path.Combine(Program.Data, "Rejected"), cancel.Token);
                throw new Exception("Unexpectedly accepted " + mode);
            }
            catch (InvalidDataException) {}
        }
        await WaitAsync(core, "document.querySelector('#root > *')");
        await core.ExecuteScriptAsync("""
            (async()=>{
              try{
                const headers={'x-studio-client':'local'};
                async function api(path,data){
                  const res=await fetch('/api/studio/'+path,{headers:{...headers,'content-type':'application/json'},
                    method:data===undefined?'GET':'POST',body:data===undefined?undefined:JSON.stringify(data)});
                  if(!res.ok)throw Error(path+' '+res.status);
                  return res.json();
                }
                headers['x-studio-session']=(await api('session')).token;
                if(!(await api('locations/browse',{})).parent)throw Error('Picker bridge');
                const existing=(await api('locations/browse',{purpose:'studio'})).parent;
                if(existing){
                  const review=await api('locations/review',{path:existing});
                  const linked=await api('locations/open',{ticket:review.ticket,confirm:true});
                  const row=(await api('projects/all')).find(p=>p.id===linked.id);
                  if(!row?.linked||row.path!==existing)throw Error('Linked folder identity');
                  const current=await api('projects/'+row.id);
                  if(current.plan.sections[0].text!=='Saved on close.')throw Error('Linked folder contents');
                  await api('projects/'+row.id+'/detach',{confirm:true,link:row.linked});
                }
                const pack=await fetch('/api/library/texel');
                if(!pack.ok || !(await pack.json()).entries?.length)throw Error('Offline references');
                const list=await api('projects');
                let item;
                if(!list.length){
                  item=await api('projects',{name:'Desktop sample'});
                  localStorage.setItem('test:workspace','ok');
                  item.plan.sections.push({id:crypto.randomUUID(),title:'Night market',text:'Close at dusk.'});
                  await api('projects/'+item.id,{revision:item.revision,plan:item.plan});
                }else{
                  if(list.length!==1||localStorage.getItem('test:workspace')!=='ok')throw Error('Profile persistence');
                  item=await api('projects/'+list[0].id);
                  if(item.plan.sections[0].title!=='Night market'||item.plan.sections[0].text!=='Saved on close.')
                    throw Error('Close did not flush the last edit.');
                }
                window.__desktopItem=item.id;
              }catch(e){window.__desktopItem='error '+String(e)}
            })()
            """);
        await WaitAsync(core, "window.__desktopItem");
        var value = JsonSerializer.Deserialize<string>(await core.ExecuteScriptAsync("window.__desktopItem"));
        if (!Guid.TryParse(value, out var id)) throw new InvalidOperationException("Storage check " + value);
        core.Navigate(service.Origin + "/?project=" + id + "&tab=bible&notour=1");
        await WaitAsync(core, "document.querySelector('article[data-bible] section[data-section-id]')");
        await core.ExecuteScriptAsync("document.querySelector('header.studio-top [aria-label=\"Settings\"]').click()");
        await WaitAsync(core, "document.querySelector('[data-desktop-update] button')");
        await core.ExecuteScriptAsync("document.querySelector('[data-desktop-update] button').click()");
        await WaitAsync(core, "document.querySelector('[data-desktop-update=\"available\"]')");
        await core.ExecuteScriptAsync("document.querySelector('[data-desktop-update] button').click()");
        await WaitAsync(core, "document.querySelector('[data-desktop-update=\"ready\"]')");
        await using (var image = File.Create(Path.Combine(Program.Data, "desktop.png")))
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, image);
        await core.ExecuteScriptAsync("""
            document.querySelector('.studio-settings').closest('dialog').querySelector('[aria-label="Close"]').click();
            """);
        await core.ExecuteScriptAsync("""
            Array.from(document.querySelectorAll('[data-bible-pane] button')).find(b=>b.textContent.trim()==='Markdown').click();
            """);
        await WaitAsync(core, "document.querySelector('textarea[data-markdown-source=\"section\"]')");
        await core.ExecuteScriptAsync("""
            {
              const field=document.querySelector('textarea[data-markdown-source="section"]');
              field.focus();
              Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'Saved on close.');
              field.dispatchEvent(new Event('input',{bubbles:true}));
            }
            """);
        File.WriteAllText(Path.Combine(Program.Data, "private-node-pid"), service.Id.ToString());
    }
}
