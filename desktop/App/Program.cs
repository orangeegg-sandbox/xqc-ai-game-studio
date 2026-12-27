using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace GameStudio;

internal static class Program
{
    internal const string Title = "xQc AI Game Studio";
    internal static readonly Version Version = new(Assembly.GetExecutingAssembly().GetName().Version!.ToString(3));
    internal static string Data { get; private set; } = "";
    internal static bool Smoke { get; private set; }
    internal static string? Failure { get; set; }
    internal static string Storage => Path.Combine(Data, ".studio");
    internal static bool Chinese => System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";

    [STAThread]
    private static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        Smoke = args is ["--smoke", _];
        if (args.Length > 0 && !Smoke) return 2;
        Data = Smoke ? Path.GetFullPath(args[1]) :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Orangeegg", Title);
        if (Smoke && !File.Exists(Path.Combine(Data, "isolated-test.marker"))) return 2;
        try
        {
            Directory.CreateDirectory(Storage);
            var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Data.ToLowerInvariant())));
            using var instance = new Mutex(true, @"Local\GameStudio-" + hash, out bool first);
            if (!first) throw new InvalidOperationException(Chinese ? "Studio 已在執行中。" : "Studio is already running.");
            using var app = new StudioWindow();
            Application.Run(app);
        }
        catch (Exception e)
        {
            Failure = e.Message;
            if (!Smoke) MessageBox.Show(e.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        if (Smoke)
            File.WriteAllText(Path.Combine(Data, "desktop-check.json"),
                JsonSerializer.Serialize(new { success = Failure == null, error = Failure, version = Version.ToString() }));
        return Failure == null ? 0 : 1;
    }
}
