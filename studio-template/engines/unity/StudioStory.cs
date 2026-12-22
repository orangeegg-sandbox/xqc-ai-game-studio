using System;
using System.Collections.Generic;
using UnityEngine;

// Optional preview controller for the generated example. Game code can also
// consume StudioManifest directly with its own movement and inventory logic.
[Serializable] public class StudioExit { public string to, label, requires; }
[Serializable] public class StudioScene {
    public string id, title, action, outcome, kind, grants;
    public StudioExit[] exits;
    public string[] assets;
}
[Serializable] public class StudioRoute { public string start; public StudioScene[] scenes; }
[Serializable] public class StudioFile { public string path, asset, kind, name, version, sha256; }
[Serializable] public class StudioManifest {
    public string format, engine, project;
    public StudioFile[] files;
    public StudioRoute story;
}
public sealed class StudioStory : MonoBehaviour {
    public StudioRoute story;
    public GameObject[] stages;
    public Texture2D[] backgrounds;
    public AudioClip[] audioClips;
    private readonly List<int> history = new List<int>();
    private readonly HashSet<string> inventory = new HashSet<string>();
    private AudioSource speaker;

    private void Start() {
        speaker = gameObject.AddComponent<AudioSource>();
        Visit(story.start);
    }

    private void Visit(string id) {
        int i = Array.FindIndex(story.scenes, s => s.id == id);
        if (i < 0) throw new InvalidOperationException("Missing scene");
        history.Add(i);
        RefreshScene();
    }

    private void RefreshScene() {
        speaker.Stop();
        inventory.Clear();
        foreach (int i in history) {
            string key = story.scenes[i].grants;
            if (!string.IsNullOrEmpty(key)) inventory.Add(key);
        }
        for (int i = 0; i < stages.Length; i++) stages[i].SetActive(i == history[history.Count-1]);
    }

    private void OnGUI() {
        if (history.Count == 0) return;
        int index = history[history.Count-1];
        StudioScene scene = story.scenes[index];
        GUILayout.BeginArea(new Rect(24, 24, Mathf.Min(410, Screen.width - 48), Screen.height - 48), GUI.skin.box);
        GUILayout.Label("STUDIO  /  " + scene.kind.ToUpperInvariant());
        if (backgrounds[index] != null) GUILayout.Label(backgrounds[index], GUILayout.Height(150));
        GUILayout.Label(scene.title);
        GUILayout.Label(scene.action);
        GUILayout.Label(scene.outcome);
        if (audioClips[index] && GUILayout.Button("Play sound")) speaker.PlayOneShot(audioClips[index]);
        foreach (var route in scene.exits) {
            GUI.enabled = string.IsNullOrEmpty(route.requires) || inventory.Contains(route.requires);
            if (GUILayout.Button(route.label)) Visit(route.to);
        }
        GUI.enabled = history.Count > 1;
        if (GUILayout.Button("Back")) {
            history.RemoveAt(history.Count-1);
            RefreshScene();
        }
        GUI.enabled = true;
        if (GUILayout.Button("Restart")) { history.Clear(); Visit(story.start); }
        GUILayout.EndArea();
    }
}
