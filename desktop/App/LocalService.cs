using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GameStudio;

internal sealed class LocalService : IDisposable
{
    private readonly Process child = new();
    private readonly TaskCompletionSource ready = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private readonly string portFile = Path.Combine(Program.Data, "window-port");
    private bool started, stopping;
    internal string Origin { get; private set; } = "";
    internal string Key { get; private set; } = "";
    internal event Action? Lost;
    internal Func<string, string?> PickFolder { get; set; } = _ => null;
    internal int Id => child.Id;

    internal async Task StartAsync()
    {
        var start = new ProcessStartInfo
        {
            FileName = Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe"),
            WorkingDirectory = Path.Combine(AppContext.BaseDirectory, "studio-template"),
            CreateNoWindow = true, UseShellExecute = false,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8
        };
        start.ArgumentList.Add("desktop/boot.mjs");
        foreach (string key in new[] { "NODE_OPTIONS", "NODE_PATH", "NODE_COMPILE_CACHE", "NODE_V8_COVERAGE" })
            start.Environment.Remove(key);
        if (Program.Smoke)
            foreach (string key in start.Environment.Keys.Where(k => k.StartsWith("STUDIO_")).ToArray())
                start.Environment.Remove(key);
        child.StartInfo = start;
        started = child.Start();
        child.BeginErrorReadLine(); // Do not write provider output or secrets to disk.
        int port = 0;
        if (File.Exists(portFile) && int.TryParse(File.ReadAllText(portFile), out int previous)
            && previous is >= 1024 and <= 65535) port = previous;
        _ = ListenAsync();
        await WriteAsync(new { type = "start", storage = Program.Storage, port,
            version = Program.Version.ToString(), offline = Program.Smoke });
        await ready.Task.WaitAsync(TimeSpan.FromSeconds(30));
    }

    private Task WriteAsync(object value) => child.StandardInput.WriteLineAsync(JsonSerializer.Serialize(value));

    private async Task ListenAsync()
    {
        try
        {
            while (!stopping && await child.StandardOutput.ReadLineAsync() is string line)
            {
                if (line.Length > 512 || !line.StartsWith('{')) continue;
                using var json = JsonDocument.Parse(line);
                var msg = json.RootElement;
                if (!msg.TryGetProperty("type", out var type)) continue;
                switch (type.GetString())
                {
                    case "ready" when !ready.Task.IsCompleted:
                        var port = msg.GetProperty("port").GetInt32();
                        var key = msg.GetProperty("key").GetString();
                        if (port is < 1024 or > 65535 || key == null || !Regex.IsMatch(key, "^[a-f0-9]{64}$"))
                            throw new InvalidDataException();
                        Origin = "http://127.0.0.1:" + port;
                        Key = key;
                        File.WriteAllText(portFile, port.ToString());
                        ready.TrySetResult();
                        break;
                    case "folder" when ready.Task.IsCompletedSuccessfully:
                        var id = msg.GetProperty("id").GetGuid();
                        string? path = null;
                        try { path = PickFolder(msg.GetProperty("purpose").GetString() ?? "new"); }
                        catch { /* Cancel selection on native-dialog failure. */ }
                        if (!stopping) await WriteAsync(new { type = "folder", id, path });
                        break;
                    case "error": return;
                }
            }
        }
        catch (Exception e) when (e is IOException or JsonException or InvalidOperationException or FormatException) {}
        finally
        {
            if (!stopping)
            {
                if (ready.Task.IsCompletedSuccessfully) Lost?.Invoke();
                else ready.TrySetException(new InvalidOperationException(Program.Chinese
                    ? "無法啟動本機服務。請檢查應用程式和儲存位置。"
                    : "Could not start the private Studio service. Check the installation and data folder."));
            }
        }
    }

    internal async Task StopAsync()
    {
        if (stopping || !started) return;
        stopping = true;
        try
        {
            if (!child.HasExited)
            {
                await WriteAsync(new { type = "stop" });
                child.StandardInput.Close();
                await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(4));
            }
        }
        catch (Exception e) when (e is IOException or TimeoutException or InvalidOperationException) {}
    }

    public void Dispose()
    {
        stopping = true;
        if (started && !child.HasExited)
        {
            try { child.StandardInput.Close(); }
            catch (IOException) {}
            if (!child.WaitForExit(2000)) child.Kill();
        }
        child.Dispose();
    }
}
