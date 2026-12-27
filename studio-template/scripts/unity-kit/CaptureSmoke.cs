using System;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using LocalGameStudio;

// Used only by check-unity-capture.mjs inside a new temporary project.
public static class CaptureSmoke
{
    const string Key = "Studio.CaptureSmoke";
    static string Root => Directory.GetParent(Application.dataPath).Parent.FullName;
    static string Kit => Path.Combine(Root, "Kit");
    static double deadline;

    public static void Prepare()
    {
        if (!Application.isBatchMode || !File.Exists(Path.Combine(Root, "disposable.studio")))
            throw new InvalidOperationException("Use the isolated Studio check.");
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        var camera = new GameObject("Game camera").AddComponent<Camera>();
        camera.tag = "MainCamera";
        camera.transform.position = new Vector3(0,0,-10);
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = new Color32(19,48,62,255);
        camera.orthographic = true;
        camera.orthographicSize = 3.25f;
        new GameObject("Ticket kiosk").AddComponent<Fare>();
        if (!EditorSceneManager.SaveScene(scene, "Assets/Harbor.unity"))
            throw new InvalidOperationException("Unable to save the temporary Unity scene.");
        SessionState.SetString(Key, "ready");
        File.WriteAllText(Path.Combine(Root, "ready"), "true");
        Install();
    }

    [InitializeOnLoadMethod]
    static void Install()
    {
        if (!Application.isBatchMode || SessionState.GetString(Key, "") == "") return;
        deadline = EditorApplication.timeSinceStartup + 60;
        EditorApplication.update -= Tick;
        EditorApplication.update += Tick;
    }

    static void Tick()
    {
        try
        {
            string stage = SessionState.GetString(Key, "");
            if (File.Exists(Path.Combine(Root, "cancel"))) { Exit(9); return; }
            if (EditorApplication.timeSinceStartup > deadline)
                throw new TimeoutException("Timeout during " + stage);
            switch (stage)
            {
                case "ready":
                    if (!File.Exists(Path.Combine(Kit, "request.json"))) return;
                    SessionState.SetString(Key, "play");
                    EditorApplication.EnterPlaymode();
                    return;
                case "play":
                    if (!EditorApplication.isPlaying || !Application.isPlaying || Time.frameCount < 4) return;
                    var selected = GameObject.Find("Ticket kiosk");
                    if (selected == null) return;
                    Selection.activeGameObject = selected;
                    var fare = Selection.activeGameObject.GetComponent<Fare>();
                    if (fare.price != 47 || fare.Route != "Pier 3") throw new InvalidOperationException("Runtime field did not change");
                    using (var fields = new SerializedObject(fare))
                    {
                        int value = fields.FindProperty("price").intValue;
                        File.WriteAllText(Path.Combine(Root, "played"), value.ToString());
                        Debug.Log("STUDIO_UNITY Play mode selected price " + value +
                            " at " + Screen.width + "x" + Screen.height + " via " + SystemInfo.graphicsDeviceType);
                    }
                    SessionState.SetString(Key, "capture");
                    deadline = EditorApplication.timeSinceStartup + 25;
                    var selectedCamera = GameObject.Find("Game camera").GetComponent<Camera>();
                    var oldTarget = selectedCamera.targetTexture;
                    var oldActive = RenderTexture.active;
                    StudioCapture.CaptureRequest(Path.Combine(Kit, "request.json"), true);
                    if (selectedCamera.targetTexture != oldTarget || RenderTexture.active != oldActive)
                        throw new InvalidOperationException("The capture did not restore the active render textures");
                    return;
                case "capture":
                    foreach (var folder in Directory.GetDirectories(Kit, "Return-*"))
                    {
                        if (!File.Exists(Path.Combine(folder, "report.json"))) continue;
                        Debug.Log("STUDIO_UNITY Camera PNG and report ready");
                        SessionState.SetString(Key, "close");
                        EditorApplication.ExitPlaymode();
                        return;
                    }
                    return;
                case "close":
                    if (!EditorApplication.isPlayingOrWillChangePlaymode) Exit(0);
                    return;
            }
        }
        catch (Exception e)
        {
            Debug.LogError("STUDIO_UNITY " + e.GetType().Name + " " + e.Message);
            Exit(10);
        }
    }

    static void Exit(int code)
    {
        SessionState.EraseString(Key);
        EditorApplication.update -= Tick;
        EditorApplication.Exit(code);
    }
}
