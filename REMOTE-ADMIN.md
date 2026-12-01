# Administration distante avec Tailscale

Le portfolio utilise une seule chaîne réseau :

```text
Téléphone → HTTPS Tailscale :8445 → http://127.0.0.1:5173 → Vite + API admin
```

- `5173` est le port local fixe. Il écoute uniquement sur `127.0.0.1`.
- `8445` est le port HTTPS Tailscale fixe.
- Le nom `*.ts.net` est lu automatiquement depuis MagicDNS : aucun hostname n'est codé en dur.
- Le hash `/#/admin` ouvre l'interface ; les routes `/__admin/*` sont traitées par le serveur local.

## Réparation initiale sur ce PC

Le diagnostic du 9 novembre 2026 indique que le service Windows fonctionne, mais que ce PC est déconnecté de Tailscale (`BackendState: NoState`).

1. Ouvrir l'application **Tailscale** et se reconnecter au bon compte/tailnet.
2. Vérifier que l'application affiche **Connected** et que **Allow incoming connections** est activé.
3. Ouvrir **PowerShell en tant qu'administrateur** et exécuter :

```powershell
cd 'C:\Users\amine\Desktop\PFE\Candidatures\Portfolio'
npm run remote:fix
npm run remote:install
npm run remote:doctor
```

`remote:fix` crée ou répare exactement la redirection HTTPS `8445 → 127.0.0.1:5173`.

`remote:install` recrée la tâche Windows **Portfolio Admin - Tailscale** avec un délai de 20 secondes après la connexion Windows et un redémarrage automatique en cas d'arrêt. L'installation de la tâche exige un terminal administrateur, mais la tâche elle-même reste à privilèges limités : son rôle est seulement de maintenir le serveur local actif. La redirection Tailscale créée par `remote:fix --bg` persiste séparément.

`remote:doctor` teste les routes locales et distantes sans modifier le portfolio.

## Utilisation quotidienne

Normalement, aucune commande n'est nécessaire : la tâche Windows démarre le serveur après la connexion à Windows.

1. Laisser le PC allumé et connecté à Internet.
2. Vérifier que Tailscale est connecté sur le PC et le téléphone, dans le même tailnet.
3. Sur le téléphone, ouvrir l'URL affichée par `npm run remote:status`, champ `adminUrl`.
4. Utiliser **Save changes** pour sauvegarder localement, puis **Publish site** pour construire et publier le portfolio.

Le journal du serveur se trouve dans `.logs/remote-server.log`.

## Commandes utiles

À lancer dans le dossier du portfolio :

| Commande | Rôle |
| --- | --- |
| `npm run remote` | Démarre le serveur local et tente de réparer le lien privé. |
| `npm run remote:status` | Affiche le hostname, les ports et toutes les URLs calculées. |
| `npm run remote:fix` | Force la redirection fixe `8445 → 5173`. |
| `npm run remote:doctor` | Teste tous les endpoints GET sûrs. |
| `npm run remote:install` | Installe/répare le démarrage automatique Windows. |

Sur ce PC, les commandes qui interrogent ou modifient Tailscale doivent être lancées dans un PowerShell administrateur, sinon le pipe Windows renvoie `Access is denied`.

## Endpoints

Après connexion, remplacez `<magic-dns>` par le nom retourné par `npm run remote:status`.

| Usage | Local | Téléphone via Tailscale |
| --- | --- | --- |
| Portfolio | `http://127.0.0.1:5173/` | `https://<magic-dns>:8445/` |
| Administration | `http://127.0.0.1:5173/#/admin` | `https://<magic-dns>:8445/#/admin` |
| Santé | `http://127.0.0.1:5173/__admin/ping` | `https://<magic-dns>:8445/__admin/ping` |
| Configuration | `/__admin/config` | même chemin distant |
| Publication | `/__admin/publish` | même chemin distant |
| État Tailscale | `/__admin/remote` | même chemin distant |
| Poids du site | `/__admin/weight` | même chemin distant |
| Médias | `/__admin/images` | même chemin distant |

Les routes d'écriture (`POST`) sont utilisées par l'interface pour sauvegarder, publier, téléverser, compresser ou supprimer des médias. Le doctor ne les déclenche jamais.

## Diagnostic rapide

### `Tailscale is logged out`

Ouvrir l'application Tailscale et se reconnecter. Si la connexion échoue encore :

```powershell
Restart-Service Tailscale
& 'C:\Program Files\Tailscale\tailscale.exe' up
```

La seconde commande peut afficher une URL de connexion : l'ouvrir et terminer l'authentification.

### `Access is denied`

Fermer le terminal, ouvrir **PowerShell en tant qu'administrateur**, revenir dans le dossier du projet et relancer la commande.

### Le local fonctionne, mais pas le téléphone

```powershell
npm run remote:status
& 'C:\Program Files\Tailscale\tailscale.exe' serve status --json
```

Vérifier aussi que le téléphone est connecté au même tailnet et que **Allow incoming connections** est activé sur le PC.

### Le serveur local ne répond pas

```powershell
Start-ScheduledTask -TaskName 'Portfolio Admin - Tailscale'
Get-ScheduledTaskInfo -TaskName 'Portfolio Admin - Tailscale'
Get-Content -Tail 100 '.logs\remote-server.log'
```

Pour un test manuel, exécuter `npm run remote` et garder la fenêtre ouverte.

## Sécurité

- Ne pas remplacer `127.0.0.1` par `0.0.0.0` : cela exposerait l'API d'écriture au réseau Wi-Fi local.
- Utiliser **Tailscale Serve**, jamais **Funnel**, afin que le panneau reste privé au tailnet.
- Ne pas partager l'URL d'administration publiquement.
