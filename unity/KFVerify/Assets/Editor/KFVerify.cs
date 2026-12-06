using UnityEngine;
using UnityEditor;
using System.IO;
using System.Linq;
using System.Text;
using System.Collections.Generic;

// KINDER FLOW: Blender에서 온 레일·손잡이 애니메이션을 Unity 물리(PhysX)로 프레임마다 충돌 검사
[InitializeOnLoad]
public static class KFVerify
{
    const string FLAG = "Assets/KinderFlow/run.flag";
    const string FBX = "Assets/KinderFlow/kinderflow_rail.fbx";
    const string OUT = "/Users/juhui/Documents/KinderFlow/3d/unity_report.json";
    static double next;

    static KFVerify() { EditorApplication.update += Poll; }

    static void Poll()
    {
        if (EditorApplication.timeSinceStartup < next) return;
        next = EditorApplication.timeSinceStartup + 2;
        if (!File.Exists(FLAG) || EditorApplication.isCompiling || EditorApplication.isUpdating) return;
        File.Delete(FLAG);
        AssetDatabase.Refresh();
        Run();
    }

    static bool Moving(string n) => n.StartsWith("p3__") || n.StartsWith("p2__") || n.StartsWith("roller__");
    static bool IsCar(string n) => n.StartsWith("p2__") || n.StartsWith("roller__");
    static bool Allowed(string m, string s) =>
        (IsCar(m) && (s.StartsWith("p0__rail_loop") || s.StartsWith("p1__rail_lower"))) ||
        (m.StartsWith("p3__") && s.StartsWith("brush__"));

    [MenuItem("KinderFlow/Verify collisions")]
    public static void Run()
    {
        AssetDatabase.ImportAsset(FBX, ImportAssetOptions.ForceUpdate);
        var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(FBX);
        var clip = AssetDatabase.LoadAllAssetsAtPath(FBX).OfType<AnimationClip>()
            .Where(c => !c.name.StartsWith("__preview__")).OrderByDescending(c => c.length).FirstOrDefault();
        var sb = new StringBuilder();
        if (prefab == null || clip == null) { File.WriteAllText(OUT, "{\"error\":\"fbx or clip missing\"}"); Debug.LogError("KinderFlow: fbx or clip missing"); return; }

        var go = (GameObject)Object.Instantiate(prefab);
        go.hideFlags = HideFlags.DontSave;
        var mov = new List<(string, MeshCollider)>(); var sta = new List<(string, MeshCollider)>();
        foreach (var mf in go.GetComponentsInChildren<MeshFilter>(true))
        {
            string n = mf.gameObject.name;
            if (n.StartsWith("plate__") || n.StartsWith("pline__") || n.StartsWith("p7__") || n.StartsWith("field__")) continue;   // 하우징은 x__ 검사용 껍데기로
            var mc = mf.gameObject.AddComponent<MeshCollider>();
            mc.sharedMesh = mf.sharedMesh;
            if (Moving(n)) { mc.convex = true; mov.Add((n, mc)); } else sta.Add((n, mc));
        }

        int frames = Mathf.RoundToInt(clip.length * 30f);
        var hits = new Dictionary<string, List<int>>(); int sanity = 0;
        for (int f = 0; f <= frames; f++)
        {
            clip.SampleAnimation(go, Mathf.Min(f / 30f, clip.length));
            Physics.SyncTransforms();
            foreach (var (mn, mc) in mov)
                foreach (var (sn, sc) in sta)
                {
                    if (Allowed(mn, sn))
                    {   // 원래 닿아 있는 곳(운반대↔레일): 검사기가 접촉을 잡아내는지 확인용
                        if (Physics.ComputePenetration(mc, mc.transform.position, mc.transform.rotation, sc, sc.transform.position, sc.transform.rotation, out _, out float d0) && d0 > 0.0005f) sanity++;
                        continue;
                    }
                    if (Physics.ComputePenetration(mc, mc.transform.position, mc.transform.rotation,
                                                   sc, sc.transform.position, sc.transform.rotation, out _, out float d) && d > 0.0005f)
                    {
                        string k = mn + " <-> " + sn;
                        if (!hits.ContainsKey(k)) hits[k] = new List<int>();
                        hits[k].Add(f);
                    }
                }
        }
        Object.DestroyImmediate(go);

        sb.Append("{\n \"engine\": \"Unity ").Append(Application.unityVersion).Append(" PhysX\",\n");
        sb.Append(" \"clip\": \"").Append(clip.name).Append("\",\n \"length_s\": ").Append(clip.length.ToString("0.000")).Append(",\n");
        sb.Append(" \"frames\": ").Append(frames + 1).Append(",\n \"moving\": ").Append(mov.Count).Append(", \"static\": ").Append(sta.Count).Append(",\n \"expected_contacts_found\": ").Append(sanity).Append(",\n \"collisions\": {");
        int i = 0;
        foreach (var kv in hits)
            sb.Append(i++ == 0 ? "\n" : ",\n").Append("  \"").Append(kv.Key).Append("\": {\"count\": ").Append(kv.Value.Count)
              .Append(", \"first_s\": ").Append((kv.Value[0] / 30f).ToString("0.00")).Append(", \"last_s\": ").Append((kv.Value[kv.Value.Count - 1] / 30f).ToString("0.00")).Append("}");
        sb.Append(hits.Count > 0 ? "\n }\n}\n" : "}\n}\n");
        File.WriteAllText(OUT, sb.ToString());
        Debug.Log("KinderFlow Unity check: collisions = " + hits.Count + " -> " + OUT);
    }
}
