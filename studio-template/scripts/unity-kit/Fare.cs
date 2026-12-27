using UnityEngine;

// A saved price of 55 becomes 47 during Play. The camera sees a simple
// ticket drawn from this live field, not a pre-baked screenshot.
public class Fare : MonoBehaviour
{
    static readonly string[] Glyphs = {
        "111101101101111", "010110010010111", "111001111100111", "111001111001111",
        "101101111001001", "111100111001111", "111100111101111", "111001010010010",
        "111101111101111", "111101111001111"
    };

    public int price = 55;
    [SerializeField] string route = "Pier 3";
    public string Route => route;

    void Awake()
    {
        price -= 8;
        var card = new Texture2D(144, 80, TextureFormat.RGBA32, false);
        var gold = new Color32(255, 214, 130, 255);
        var ink = new Color32(19, 48, 62, 255);
        for (int y = 0; y < card.height; y++)
        for (int x = 0; x < card.width; x++)
        {
            bool border = ((x == 4 || x == 139) && y >= 4 && y <= 75) ||
                          ((y == 4 || y == 75) && x >= 4 && x <= 139);
            card.SetPixel(x, y, border ? ink : gold);
        }
        string digits = price.ToString();
        for (int digit = 0; digit < digits.Length; digit++)
        {
            string mask = Glyphs[digits[digit] - '0'];
            for (int y = 0; y < 50; y++)
            for (int x = 0; x < 30; x++)
                if (mask[(4 - y / 10) * 3 + x / 10] == '1')
                    card.SetPixel(37 + digit * 40 + x, 15 + y, ink);
        }
        card.filterMode = FilterMode.Point;
        card.Apply();
        gameObject.AddComponent<SpriteRenderer>().sprite = Sprite.Create(card,
            new Rect(0,0,card.width,card.height),new Vector2(0.5f,0.5f),20,0,SpriteMeshType.FullRect);
    }
}
