<div align="center">

<img src="icon.png" width="96" alt="" />

# ISAFocus

**Tes TD, TP et examens, sans te disperser.**

**[Télécharger](https://volubal.github.io/isafocus-releases/)** · [Toutes les versions](https://github.com/Volubal/isafocus-releases/releases)

</div>

Ce dépôt publie les versions d’ISAFocus pour macOS, Windows et Linux, et la page de téléchargement. Une fois installée, l’app se met à jour toute seule depuis ces versions.

## Première ouverture

### macOS

En une ligne : ouvre **Terminal** (<kbd>⌘</kbd> <kbd>espace</kbd>, tape « Terminal », <kbd>↩</kbd>), colle cette ligne, puis <kbd>↩</kbd>.

```bash
curl -fsSL https://volubal.github.io/isafocus-releases/install.sh | bash
```

Ou avec le `.dmg` :

1. Ouvre le `.dmg` et glisse ISAFocus dans **Applications**.
2. Ouvre ISAFocus une première fois et ferme l’alerte.
3. **Réglages Système › Confidentialité et sécurité** : descends jusqu’à **Ouvrir quand même**, clique, puis confirme.

### Windows

1. Lance l’installateur.
2. Si SmartScreen s’affiche : **Informations complémentaires › Exécuter quand même**.

### Linux

Dans un terminal, depuis le dossier du téléchargement :

AppImage, toutes les distributions

```bash
chmod +x ISAFocus_*.AppImage && ./ISAFocus_*.AppImage
```

Debian, Ubuntu

```bash
sudo apt install ./ISAFocus_*.deb
```

Fedora

```bash
sudo dnf install ./ISAFocus-*.rpm
```
