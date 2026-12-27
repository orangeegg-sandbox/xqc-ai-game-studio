using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GameStudio;

internal sealed class StudioWindow : Form
{
    private readonly LocalService service = new();
    private readonly Updates updates = new(Program.Smoke ? new SmokeTransport() : null);
    private readonly WebView2 browser = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(248,248,248) };
    private readonly Label splash = new() { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
        Text = Program.Chinese ? "正在開啟 Studio…" : "Opening Studio…", AutoSize = false };
    private CoreWebView2Environment? environment;
    private TaskCompletionSource<bool>? saving;
    private bool stopping, mayClose, started;
    private bool busyCheck;
    private bool smokeRunning;

    internal StudioWindow()
    {
        Text = Program.Title;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(900, 550);
        var bounds = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1340, 820);
        Size = new Size(Math.Min(1460, bounds.Width), Math.Min(940, bounds.Height));
        if (Program.Smoke) { ShowInTaskbar = false; Opacity = 0; }
        Controls.Add(browser);
        Controls.Add(splash);
        splash.BringToFront();
        service.PickFolder = PickFolder;
        service.Lost += () => {
            if (!stopping) Fail(new InvalidOperationException(Program.Chinese
                ? "本機服務已停止。請重新開啟 Studio。" : "The local service stopped. Please reopen Studio."));
        };
        Shown += OpenAsync;
        FormClosing += CloseAsync;
        FormClosed += (_, _) => { updates.Dispose(); service.Dispose(); };
    }

    private string? PickFolder(string purpose)
    {
        if (Program.Smoke)
        {
            var sample = Path.Combine(Program.Data, "Existing Studio");
            return purpose != "studio" ? Program.Data : Directory.Exists(sample) ? sample : null;
        }
        bool zh = Program.Chinese;
        using var dialog = new FolderBrowserDialog {
            Description = purpose switch {
                "studio" => zh ? "選擇現有的 Studio 企劃資料夾" : "Choose an existing Studio project folder",
                "engine" => zh ? "選擇現有遊戲資料夾" : "Choose an existing game folder",
                _ => zh ? "選擇企劃的上層資料夾" : "Choose a parent folder for your project"
            },
            UseDescriptionForTitle = true, ShowNewFolderButton = purpose == "new", AutoUpgradeEnabled = true
        };
        return dialog.ShowDialog(this) == DialogResult.OK ? dialog.SelectedPath : null;
    }

    private void Fail(Exception error)
    {
        if (IsDisposed || stopping) return;
        Program.Failure = Program.Smoke ? error.ToString() : error.Message;
        if (!Program.Smoke) MessageBox.Show(this, error.Message, Program.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        started = false;
        Close();
    }

    private async void OpenAsync(object? sender, EventArgs args)
    {
        try
        {
            var options = new CoreWebView2EnvironmentOptions("--disable-background-networking --disable-sync");
            var opening = CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "WebView"), options);
            await Task.WhenAll(opening, service.StartAsync());
            if (stopping || IsDisposed) return;
            environment = await opening;
            await browser.EnsureCoreWebView2Async(environment);
            var core = browser.CoreWebView2;
            Configure(core, this);
            if (Program.Smoke) Smoke.Watch(core, environment);
            core.WebMessageReceived += Message;
            updates.Changed += () => {
                if (!stopping && !IsDisposed && IsStudio(core.Source))
                    core.PostWebMessageAsJson(JsonSerializer.Serialize(updates.Status));
            };
            core.NavigationCompleted += async (_, e) => {
                if (stopping || IsDisposed) return;
                if (!e.IsSuccess)
                {
                    if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                        Fail(new InvalidOperationException("Studio could not open the local workspace. " + e.WebErrorStatus));
                    return;
                }
                splash.Hide();
                started = true;
                browser.Focus();
                if (Program.Smoke && !smokeRunning)
                {
                    smokeRunning = true;
                    try { await Smoke.RunAsync(core, service, environment, Handle); Close(); }
                    catch (Exception ex) { Fail(ex); }
                }
            };
            core.Navigate(service.Origin + "/?projects=1");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            Fail(new InvalidOperationException(Program.Chinese
                ? "請先安裝 Microsoft Edge WebView2 Runtime，再重新開啟 Studio。"
                : "Install the Microsoft Edge WebView2 Runtime, then reopen Studio."));
        }
        catch (Exception ex) { Fail(ex); }
    }

    private bool IsStudio(string address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri) && uri.UserInfo.Length == 0 &&
        uri.GetLeftPart(UriPartial.Authority) == service.Origin;

    private static bool IsGame(string address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri) && uri.Scheme == "http" &&
        uri.Host == "127.0.0.1" && uri.UserInfo.Length == 0 &&
        Regex.IsMatch(uri.AbsolutePath, @"^/[a-f0-9]{36}/(?:index\.html)?$");

    private void External(string address)
    {
        if (Program.Smoke || !Uri.TryCreate(address, UriKind.Absolute, out var uri) ||
            uri.Scheme != "https" || uri.UserInfo.Length > 0) return;
        string question = Program.Chinese ? "用預設瀏覽器開啟以下網站？" : "Open this site in your default browser?";
        if (MessageBox.Show(this, question + "\n\n" + uri.Host, Program.Title, MessageBoxButtons.OKCancel,
            MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.OK) return;
        try { using var external = Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
        catch { MessageBox.Show(this, uri.AbsoluteUri, Program.Title); }
    }

    private void Configure(CoreWebView2 core, Form owner)
    {
        bool main = owner == this;
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.IsWebMessageEnabled = main;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsReputationCheckingRequired = true;
        core.AddWebResourceRequestedFilter(service.Origin + "/*", CoreWebView2WebResourceContext.All,
            CoreWebView2WebResourceRequestSourceKinds.All);
        core.WebResourceRequested += (_, e) => {
            if (IsStudio(e.Request.Uri)) e.Request.Headers.SetHeader("X-Studio-Window", service.Key);
        };
        core.NavigationStarting += (_, e) => {
            if (IsStudio(e.Uri) || (!main && (e.Uri == "about:blank" || IsGame(e.Uri)))) return;
            e.Cancel = true;
            if (e.IsUserInitiated) External(e.Uri);
        };
        core.PermissionRequested += (_, e) => {
            if (e.PermissionKind != CoreWebView2PermissionKind.ClipboardRead)
                e.State = CoreWebView2PermissionState.Deny;
        };
        core.WindowCloseRequested += (_, _) => owner.Close();
        core.NewWindowRequested += async (_, e) => {
            if (!main || stopping || (!IsStudio(e.Uri) && !IsGame(e.Uri) && e.Uri is not ("" or "about:blank")))
            {
                e.Handled = true;
                if (e.IsUserInitiated) External(e.Uri);
                return;
            }
            using var deferral = e.GetDeferral();
            var popup = new Form {
                Text = Program.Title, Icon = Icon, StartPosition = FormStartPosition.CenterParent,
                Size = new Size(Math.Min(Width, 1200), Math.Min(Height, 800)), ShowInTaskbar = !Program.Smoke,
                Opacity = Program.Smoke ? 0 : 1
            };
            try
            {
                var pane = new WebView2 { Dock = DockStyle.Fill };
                popup.Controls.Add(pane);
                popup.Show(this);
                await pane.EnsureCoreWebView2Async(environment);
                Configure(pane.CoreWebView2, popup);
                pane.CoreWebView2.DocumentTitleChanged += (_, _) => popup.Text = pane.CoreWebView2.DocumentTitle;
                e.NewWindow = pane.CoreWebView2;
                e.Handled = true;
            }
            catch
            {
                e.Handled = true;
                popup.Dispose();
                if (Program.Smoke) Program.Failure = "Could not open game or credits window.";
            }
        };
    }

    private async void Message(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!IsStudio(e.Source)) return;
        string value;
        try { value = e.TryGetWebMessageAsString(); }
        catch { return; }
        if (value is "studio:saved" or "studio:unsaved")
        {
            saving?.TrySetResult(value == "studio:saved");
            return;
        }
        if (stopping) return;
        if (value.Split(':') is ["studio", "update", var command, var language] &&
            command is "state" or "check" or "download" or "open")
            await updates.RespondAsync(command, this, language == "zh-Hant");
    }

    private async void CloseAsync(object? sender, FormClosingEventArgs e)
    {
        if (mayClose) return;
        e.Cancel = true;
        if (stopping || busyCheck) return;
        busyCheck = true;
        await Task.Yield();
        if (started)
        {
            bool saved = false;
            try
            {
                saving = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                browser.CoreWebView2.PostWebMessageAsString("studio:save");
                saved = await saving.Task.WaitAsync(TimeSpan.FromSeconds(8));
            }
            catch { /* With no acknowledgement the user must confirm the close. */ }
            finally { saving = null; }
            if (!saved)
            {
                if (Program.Smoke) Program.Failure = "No acknowledgement when saving the workspace on close.";
                else if (MessageBox.Show(this, Program.Chinese
                    ? "未能確認儲存成功。要放棄未儲存的變更並關閉嗎？"
                    : "Studio could not confirm your changes were saved. Discard unsaved changes and close?",
                    Program.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Warning,
                    MessageBoxDefaultButton.Button2) != DialogResult.Yes) { busyCheck = false; return; }
            }
        }
        stopping = true;
        foreach (var popup in OwnedForms) popup.Close();
        browser.Dispose();
        await service.StopAsync();
        mayClose = true;
        Close();
    }
}
