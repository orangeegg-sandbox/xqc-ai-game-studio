// Uses the .NET Framework included with Windows 10/11. The installed app
// carries its own .NET and Node runtimes. No elevation or registry entries.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class Setup : Form
{
    private const string App = "xQc AI Game Studio";
    private static readonly string Version = Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
    private static readonly bool Chinese = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";
    private static string L(string en, string zh) { return Chinese ? zh : en; }

    private readonly TextBox path = new TextBox { ReadOnly = true, BorderStyle = BorderStyle.FixedSingle, Dock = DockStyle.Fill };
    private readonly Label note = new Label { AutoSize = true, ForeColor = Color.FromArgb(74,81,99), MaximumSize = new Size(490,0) };
    private readonly CheckBox shortcut = new CheckBox { AutoSize = true, Checked = true };
    private readonly ProgressBar progress = new ProgressBar { Dock = DockStyle.Fill, Height = 7, Visible = false };
    private readonly Button browse = new Button { AutoSize = true, Text = L("Browse…", "瀏覽…") };
    private readonly Button action = new Button { AutoSize = true, Text = L("Install", "安裝") };
    private readonly Button cancel = new Button { AutoSize = true, Text = L("Cancel", "取消") };
    private bool installing, complete;

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length == 2 && args[0] == "--extract")
        {
            // Exact same verification and atomic installation as interactive
            // setup, without a shortcut, launch or a write to the user's profile.
            try { Extract(args[1], null); return 0; }
            catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
        }
        if (args.Length != 0) return 2;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Setup());
        return 0;
    }

    private Setup()
    {
        Text = App + L(" setup", " 安裝程式");
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        Font = new Font("Segoe UI",10F);
        BackColor = Color.White;
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        Padding = new Padding(24);
        var panel = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Fill };
        panel.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,410));
        panel.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        var heading = new Label { Text = App + "  " + Version, Font = new Font("Segoe UI",17F,FontStyle.Bold), AutoSize=true };
        var location = new Label { Text = L("Install for this account", "為這個帳戶安裝"), AutoSize = true, Margin = new Padding(3,16,3,4) };
        panel.Controls.Add(heading,0,0); panel.SetColumnSpan(heading,2);
        panel.Controls.Add(location,0,1);
        panel.Controls.Add(path,0,2); panel.Controls.Add(browse,1,2);
        path.Margin = new Padding(3,6,5,3);
        shortcut.Text = L("Add a Start menu shortcut", "在開始功能表加入捷徑");
        panel.Controls.Add(shortcut,0,3); panel.SetColumnSpan(shortcut,2);
        note.Text = L("Earlier versions and your projects stay in place. Studio uses the Microsoft Edge WebView2 Runtime included on most Windows PCs.",
            "舊版本及企劃資料會保留。Studio 使用大部分 Windows 電腦內置的 Microsoft Edge WebView2 Runtime。");
        note.Margin = new Padding(3,12,3,12);
        panel.Controls.Add(note,0,4); panel.SetColumnSpan(note,2);
        panel.Controls.Add(progress,0,5); panel.SetColumnSpan(progress,2);
        var buttons = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.RightToLeft, Dock = DockStyle.Fill, WrapContents=false };
        foreach (var button in new[] {action,cancel})
        {
            button.Padding = new Padding(15,5,15,5);
            button.UseVisualStyleBackColor = true;
            buttons.Controls.Add(button);
        }
        action.FlatStyle = FlatStyle.Flat;
        action.BackColor = Color.FromArgb(29,35,49);
        action.ForeColor = Color.White;
        action.UseVisualStyleBackColor = false;
        panel.Controls.Add(buttons,0,6); panel.SetColumnSpan(buttons,2);
        Controls.Add(panel);
        Pick(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Orangeegg"));
        AcceptButton = action;
        CancelButton = cancel;
        browse.Click += delegate {
            try
            {
                string selected = ExplorerFolderPicker.Show(Handle, L("Choose an installation folder", "選擇安裝資料夾"));
                if (!String.IsNullOrEmpty(selected)) Pick(selected);
            }
            catch (System.Runtime.InteropServices.COMException)
            {
                MessageBox.Show(this, L("Could not open the Windows folder picker.", "無法開啟 Windows 資料夾選擇器。"),
                    App, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        };
        cancel.Click += delegate { Close(); };
        FormClosing += delegate(object sender, FormClosingEventArgs e) { e.Cancel = installing; };
        action.Click += Install;
    }

    private void Pick(string root)
    {
        path.Text = Path.Combine(root,"GameStudio",Version);
        path.SelectionStart = path.Text.Length;
        path.ScrollToCaret();
    }

    private async void Install(object sender, EventArgs args)
    {
        if (installing) return;
        string app = Path.Combine(path.Text,"GameStudio.exe");
        if (complete)
        {
            try { Process.Start(new ProcessStartInfo(app) { UseShellExecute = true }); Close(); }
            catch { MessageBox.Show(this,app,App); }
            return;
        }
        installing = true;
        progress.Visible = true;
        action.Enabled = cancel.Enabled = browse.Enabled = shortcut.Enabled = false;
        note.Text = L("Checking the package and installing Studio…", "正在核對套件及安裝 Studio…");
        try
        {
            string folder = path.Text;
            var status = new Progress<int>(value => progress.Value = value);
            await Task.Run(() => Extract(folder,status));
            complete = true;
            note.Text = L("Installation complete. Close any earlier version before starting Studio.",
                "安裝完成。啟動 Studio 前，請先關閉舊版本。");
            if (shortcut.Checked)
            {
                try { Link(app); }
                catch { note.Text = L("Studio is installed. The shortcut was not changed. Open GameStudio.exe in the folder above.",
                    "安裝完成，捷徑沒有變更。請在上方資料夾開啟 GameStudio.exe。"); }
            }
            action.Text = L("Open Studio","開啟 Studio");
            cancel.Text = L("Close","關閉");
        }
        catch (Exception e)
        {
            note.Text = L("Could not install Studio. ", "未能完成安裝。") + e.Message;
            shortcut.Enabled = browse.Enabled = true;
        }
        finally
        {
            installing = false;
            progress.Visible = false;
            action.Enabled = cancel.Enabled = true;
        }
    }

    private static void Link(string app)
    {
        string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), App+".lnk");
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link = shell.CreateShortcut(path);
        if (File.Exists(path) && !String.Equals(Path.GetFileName((string)link.TargetPath),"GameStudio.exe",StringComparison.OrdinalIgnoreCase))
            throw new IOException();
        link.TargetPath = app;
        link.WorkingDirectory = Path.GetDirectoryName(app);
        link.Arguments = "";
        link.IconLocation = app + ",0";
        link.Description = App;
        link.Save();
    }

    private static void Extract(string target, IProgress<int> progress)
    {
        if (!Path.IsPathRooted(target) || target.StartsWith(@"\\",StringComparison.Ordinal)) throw new IOException("Choose a local folder.");
        target = Path.GetFullPath(target);
        if (File.Exists(target) || Directory.Exists(target))
            throw new IOException(L("This version folder already exists. Choose another location.",
                "目標版本資料夾已存在。請選擇其他位置。"));
        string parent = Path.GetDirectoryName(target);
        Directory.CreateDirectory(parent);
        // Keep the temporary suffix short for .NET Framework's MAX_PATH
        // handling under nested checkout or custom installation folders.
        string stage = Path.Combine(parent,".gs-"+Guid.NewGuid().ToString("N").Substring(0,15));
        if (Directory.Exists(stage) || File.Exists(stage)) throw new IOException("Cannot stage this installation.");
        var assembly = Assembly.GetExecutingAssembly();
        using (var payload = assembly.GetManifestResourceStream("Studio.zip"))
        using (var sha = SHA256.Create())
        using (var expected = new StreamReader(assembly.GetManifestResourceStream("Studio.sha256")))
        {
            string digest = BitConverter.ToString(sha.ComputeHash(payload)).Replace("-","");
            if (!String.Equals(digest,expected.ReadToEnd().Trim(),StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Invalid installer checksum.");
            payload.Position = 0;
            Directory.CreateDirectory(stage);
            try
            {
                using (var zip = new ZipArchive(payload, ZipArchiveMode.Read))
                {
                    int i = 0, percent = 0;
                    foreach (var item in zip.Entries)
                    {
                        string key = item.FullName.Replace('/',Path.DirectorySeparatorChar);
                        string file = Path.GetFullPath(Path.Combine(stage,key));
                        if (key.Contains(":") || Path.IsPathRooted(key) || !file.StartsWith(stage+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                            throw new InvalidDataException();
                        if (item.Name.Length == 0) Directory.CreateDirectory(file);
                        else
                        {
                            Directory.CreateDirectory(Path.GetDirectoryName(file));
                            using (var input = item.Open())
                            using (var output = new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                                input.CopyTo(output);
                        }
                        int next = ++i*100 / zip.Entries.Count;
                        if (progress!=null && percent!=next) progress.Report(next);
                        percent = next;
                    }
                }
                if (!File.Exists(Path.Combine(stage,"GameStudio.exe")) ||
                    !File.Exists(Path.Combine(stage,"runtime","node.exe"))) throw new InvalidDataException();
                Directory.Move(stage,target);
            }
            catch
            {
                // Only remove the newly created private staging folder, never
                // the target or the surrounding installation directory.
                if (Directory.Exists(stage) && (File.GetAttributes(stage)&FileAttributes.ReparsePoint)==0)
                    Directory.Delete(stage,true);
                throw;
            }
        }
    }
}
