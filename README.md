# Västtrafik Board

Home Assistant custom integration (HACS) som visar en avgångstavla för en Västtrafik-hållplats, i stil med Västtrafiks egna tavlor men med de de närmaste avgångarna per läge (antal väljs själv, standard 3) (A/B …), minuter kvar, förseningar/inställda och **färg efter hur lång tid det tar att gå dit**.

## Installera (HACS)
1. HACS → ⋮ → *Anpassade databaser* → lägg till `https://github.com/Wolfskii/ha-vasttrafik-board` som typ **Integration**.
2. Ladda ner *Västtrafik Board*, starta om Home Assistant.
3. Inställningar → Enheter och tjänster → Lägg till integration → *Västtrafik Board*:
   nyckel + hemlighet (Västtrafiks utvecklarkonto, Planera Resa v4) → sök hållplats → välj lägen → gångtider.
4. Kortet laddas automatiskt. Lägg till på en dashboard:

```yaml
type: custom:vasttrafik-board-card
entities:
  - sensor.overasvallen_goteborg_lage_a_mot_fredriksdal
  - sensor.overasvallen_goteborg_lage_b_mot_redbergsplatsen
```

## Färger (gångtid ställs in under *Konfigurera*)
| Färg | Betydelse |
|---|---|
| Röd | Under snabb gångtid – hinns inte |
| Orange | Mellan snabb och normal gångtid – hinns om du skyndar |
| Gul | Normal gångtid upp till +2 min – precis |
| Grön | Gott om tid |
| Grå | Inställd |

## Trafikstörningar
Kräver att din Västtrafik-app prenumererar på *Traffic Situations API*. Utan det visas inga varningar (inget fel).
Sensorerna har attribut `departures` och `traffic_situations`.
