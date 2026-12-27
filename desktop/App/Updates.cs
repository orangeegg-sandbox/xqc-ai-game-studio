using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GameStudio;

// Only GitHub's stable release for the configured fork. The WebView never
// supplies a path, URL, digest, executable name or arguments.
internal sealed class Updates : IDisposable
{
    internal const string Repo = "orangeegg-sandbox/xqc-ai-game-studio";
    internal const string Latest = "https://api.github.com/repos/" + Repo + "/releases/latest";
    internal sealed record Candidate(Version Version, string File, Uri Url, byte[] Digest, long Bytes);
    private readonly HttpClient client;
    private readonly CancellationTokenSource lifetime = new();
    private Candidate? candidate;
    private string? verified;
    private string state = "idle";
    private int percent;
    private bool working;
    internal event Action? Changed;
    internal object Status => new { type = "studio-update", state, percent, version = candidate?.Version.ToString() };

    internal Updates(HttpMessageHandler? test = null)
    {
        client = new HttpClient(test ?? new HttpClientHandler
        {
            AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false
        });
        client.DefaultRequestHeaders.UserAgent.ParseAdd("Orangeegg-GameStudio/" + Program.Version);
        client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        client.Timeout = TimeSpan.FromSeconds(20);
    }

    private void Set(string value, int progress = 0)
    {
        state = value;
        percent = progress;
        if (!lifetime.IsCancellationRequested) Changed?.Invoke();
    }

    internal static Candidate? Parse(JsonElement release, Version current)
    {
        if (release.GetProperty("draft").GetBoolean() || release.GetProperty("prerelease").GetBoolean())
            throw new InvalidDataException();
        string tag = release.GetProperty("tag_name").GetString() ?? "";
        if (!Regex.IsMatch(tag, @"^v[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}\z") ||
            !Version.TryParse(tag[1..], out var next) || "v" + next != tag) throw new InvalidDataException();
        if (next <= current) return null;
        string name = "GameStudio-Setup-" + tag + "-windows-x64.exe";
        var entry = release.GetProperty("assets").EnumerateArray().Single(a => a.GetProperty("name").GetString() == name);
        long length = entry.GetProperty("size").GetInt64();
        string url = "https://github.com/" + Repo + "/releases/download/" + tag + "/" + name;
        string hash = entry.GetProperty("digest").GetString() ?? "";
        if (length <= 0 || length > 512 * 1024 * 1024 || entry.GetProperty("state").GetString() != "uploaded" ||
            entry.GetProperty("browser_download_url").GetString() != url ||
            !Regex.IsMatch(hash, @"^sha256:[a-fA-F0-9]{64}\z")) throw new InvalidDataException();
        return new Candidate(next, name, new Uri(url), Convert.FromHexString(hash[7..]), length);
    }

    internal async Task<Candidate?> CheckAsync(CancellationToken cancel)
    {
        using var res = await client.GetAsync(Latest, HttpCompletionOption.ResponseHeadersRead, cancel);
        if (res.StatusCode == HttpStatusCode.NotFound) return null;
        res.EnsureSuccessStatusCode();
        await res.Content.LoadIntoBufferAsync(1024 * 1024, cancel);
        using var data = JsonDocument.Parse(await res.Content.ReadAsByteArrayAsync(cancel));
        return Parse(data.RootElement, Program.Version);
    }

    internal async Task<string> DownloadAsync(Candidate release, string root, CancellationToken cancel)
    {
        string directory = Directory.CreateDirectory(Path.Combine(root, Guid.NewGuid().ToString("N"))).FullName;
        string target = Path.Combine(directory, release.File);
        string temp = target + ".part";
        try
        {
            Uri url = release.Url;
            for (int attempt = 0; attempt < 3; ++attempt)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/octet-stream"));
                using var res = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel);
                if ((int)res.StatusCode is 301 or 302 or 303 or 307 or 308)
                {
                    var dest = res.Headers.Location;
                    if (dest == null || !dest.IsAbsoluteUri || dest.Scheme != "https" || !dest.IsDefaultPort ||
                        dest.UserInfo.Length > 0 || dest.Host is not ("release-assets.githubusercontent.com"
                        or "objects.githubusercontent.com" or "github-releases.githubusercontent.com"))
                        throw new InvalidDataException();
                    url = dest;
                    continue;
                }
                if (res.StatusCode != HttpStatusCode.OK ||
                    (res.Content.Headers.ContentLength is long n && n != release.Bytes))
                    throw new InvalidDataException();
                using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
                long size = 0;
                await using (var body = await res.Content.ReadAsStreamAsync(cancel))
                await using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
                {
                    var buffer = new byte[81920];
                    int count;
                    while ((count = await body.ReadAsync(buffer, cancel)) > 0)
                    {
                        size += count;
                        if (size > release.Bytes) throw new InvalidDataException();
                        hash.AppendData(buffer, 0, count);
                        await output.WriteAsync(buffer.AsMemory(0, count), cancel);
                        int progress = (int)(size * 100 / release.Bytes);
                        if (progress != percent) Set("downloading", progress);
                    }
                }
                if (size != release.Bytes || !CryptographicOperations.FixedTimeEquals(release.Digest, hash.GetHashAndReset()))
                    throw new InvalidDataException();
                File.Move(temp, target);
                return target;
            }
            throw new InvalidDataException();
        }
        catch
        {
            File.Delete(temp);
            Directory.Delete(directory);
            throw;
        }
    }

    internal async Task RespondAsync(string command, IWin32Window owner, bool chinese)
    {
        if (working || command == "state") { Changed?.Invoke(); return; }
        working = true;
        using var cancel = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
        cancel.CancelAfter(TimeSpan.FromMinutes(10));
        try
        {
            if (command == "check")
            {
                candidate = null;
                verified = null;
                Set("checking");
                candidate = await CheckAsync(cancel.Token);
                Set(candidate == null ? "current" : "available");
            }
            else if (command == "download" && state == "available" && candidate != null)
            {
                Set("downloading");
                verified = await DownloadAsync(candidate, Path.Combine(Program.Data, "Updates"), cancel.Token);
                Set("ready");
            }
            else if (command == "open" && state == "ready" && candidate != null && verified != null && !Program.Smoke)
            {
                if (MessageBox.Show(owner, chinese
                    ? "開啟已核對的安裝程式？安裝後請關閉這個視窗，再啟動新版本。"
                    : "Open the verified installer? When setup finishes, close this window before launching the new version.",
                    Program.Title + " " + candidate.Version, MessageBoxButtons.OKCancel, MessageBoxIcon.Question,
                    MessageBoxDefaultButton.Button2) != DialogResult.OK) return;
                using var file = new FileStream(verified, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
                if (file.Length != candidate.Bytes) throw new InvalidDataException();
                var digest = await SHA256.HashDataAsync(file, cancel.Token);
                if (!CryptographicOperations.FixedTimeEquals(candidate.Digest, digest)) throw new InvalidDataException();
                using var installer = Process.Start(new ProcessStartInfo(verified) { UseShellExecute = true });
                Set("opened");
            }
        }
        catch (Exception) { Set("error"); }
        finally { working = false; }
    }

    public void Dispose()
    {
        lifetime.Cancel();
        client.Dispose();
        lifetime.Dispose();
    }
}
