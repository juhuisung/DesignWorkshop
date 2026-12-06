using UnityEditor;

// FBX를 충돌 검사에 쓸 수 있게: 메시 읽기 허용 + 일반 애니메이션
public class KFImport : AssetPostprocessor
{
    void OnPreprocessModel()
    {
        if (!assetPath.Contains("KinderFlow")) return;
        var mi = (ModelImporter)assetImporter;
        mi.isReadable = true;
        mi.animationType = ModelImporterAnimationType.Generic;
        mi.importAnimation = true;
        mi.resampleCurves = false;
        mi.animationCompression = ModelImporterAnimationCompression.Off;
    }
}
