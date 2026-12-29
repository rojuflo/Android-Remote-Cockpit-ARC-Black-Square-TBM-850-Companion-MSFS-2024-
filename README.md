================================================================================
ANDROID REMOTE COCKPIT (ARC) — BLACK SQUARE TBM 850 (MSFS 2024)
Texte descriptif pour Flightsim.to (English + Français)
Remplacez [VOTRE_URL_ICI] par votre lien public avant publication.
================================================================================

--------------------------------------------------------------------------------
ENGLISH
--------------------------------------------------------------------------------

Title:
Android Remote Cockpit (ARC) — Black Square TBM 850 Companion (MSFS 2024)

Description:
Android Remote Cockpit (ARC) is a free, bilingual (EN / FR) touchscreen companion application for the Black Square TBM 850 in Microsoft Flight Simulator 2024, designed for use on an Android tablet, smartphone, or secondary screen over a local Wi-Fi network.

How it works:
The application runs in a browser (and can be added to an Android home screen for fullscreen use). It communicates directly with MSFS 2024 over your local Wi-Fi through two plain-text helper files downloaded to your Windows PC. No account or external server is required.

Demo Mode and Live Mode:
When not connected to MSFS 2024, ARC runs in Demo Mode using simplified simulated values so the interface can be previewed beforehand. Once connected to the PC, displays and controls synchronize directly with the simulator.

Panels and controls:
- PFD / AP: EFS 40 style flight displays, rotary controls (HDG, CRS, BARO, ALT, VS), KFC 325 autopilot modes, fullscreen PFD zoom, and side-strip controls (gear, flaps, trim, OAT).
- Monitoring: Annunciator panel (Warning / Caution), PT6A-66D engine gauges, and ETM panel with stopwatch.
- Radio: Audio panel, COM1/2, NAV1/2, ADF, KT 76C transponder, and DME.
- Pressurization (Press): Oxygen, cabin pressurization gauges, Bleed Air, air conditioning, airflow controls, altitude, rate, temperature, and defog settings.
- Switch: Exterior lighting, de-ice / defrost controls, inertial separator, and lamp test.
- Options: EN / FR language toggle, Night Mode filter, fullscreen mode, keep-screen-awake option, and optional haptic feedback.

Direct flight controls and physical hardware:
- Secondary feature: The zoomed PFD includes an optional toggle to display a 2D stick, throttle lever, and rudder bar. These controls are provided strictly as a minor convenience and are not the primary purpose of the application, which focuses on avionics, autopilot, radios, engine monitoring, pressurization, lighting, and de-ice systems.
- Possible conflicts with hardware: Using these touch flight controls while a physical joystick, yoke, rudder, or throttle quadrant is connected to the PC can produce conflicting inputs in MSFS 2024, particularly on the throttle axis.
- Recommended approach:
  - Keep physical hardware for primary flight axes (stick/yoke, rudder, throttle) and use ARC for autopilot, radios, and cockpit systems.
  - To use the tablet flight controls instead, unplug the corresponding hardware or use an MSFS control profile without those axes assigned.
  - If a physical throttle lever causes unwanted fluctuations, add a small deadzone in MSFS 2024 sensitivity settings.

Requirements (live connection):
- Microsoft Flight Simulator 2024 and the Black Square TBM 850
- Windows PC and tablet/phone on the same local Wi-Fi network
- Python 3 on the PC and the MobiFlight WASM module installed in the MSFS 2024 Community folder

Basic setup:
1. Open the app URL on your tablet: https://remote-cockpit-tbm850.ai.studio
2. On your Windows PC, open the Install tab and follow the built-in tutorial to download and run the two helper files (tbm850_bridge.py and Lancer_Bridge_TBM850.bat).
3. Load the Black Square TBM 850 in MSFS 2024.
4. On the tablet, enter the local IP address shown on the PC window and connect.

Privacy and transparency:
- Both PC helper files are readable plain-text scripts (no compiled executable).
- All communication remains on your local Wi-Fi network; no account, cloud service, or tracking is used.


--------------------------------------------------------------------------------
FRANÇAIS
--------------------------------------------------------------------------------

Titre :
Android Remote Cockpit (ARC) — Compagnon Black Square TBM 850 (MSFS 2024)

Description :
Android Remote Cockpit (ARC) est une application compagnon tactile gratuite et bilingue (FR / EN) destinée au Black Square TBM 850 sous Microsoft Flight Simulator 2024, utilisable sur tablette Android, smartphone ou second écran via le réseau Wi-Fi local.

Fonctionnement :
L'application s'ouvre dans un navigateur (et peut être ajoutée à l'écran d'accueil Android pour un affichage plein écran). Elle communique directement avec MSFS 2024 sur votre réseau local grâce à deux fichiers en texte clair placés sur votre PC Windows. Aucun compte ni serveur externe n'est nécessaire.

Mode Démo et mode connecté :
Hors connexion, ARC démarre en Mode Démo avec des valeurs simulées simplifiées permettant de consulter l'interface. Une fois reliée au PC, l'application est synchronisée directement avec le simulateur.

Panneaux et commandes :
- PFD / AP : affichages de vol style EFS 40, encodeurs (HDG, CRS, BARO, ALT, VS), pilote automatique KFC 325, zoom plein écran du PFD et commandes latérales (train, volets, trim, OAT).
- Monitoring : bandeau d'alertes (Warning / Caution), cadrans moteur PT6A-66D et panneau ETM avec chronomètre.
- Radio : panneau audio, COM1/2, NAV1/2, ADF, transpondeur KT 76C et DME.
- Pressu : oxygène, jauges de pressurisation cabine, Bleed Air, climatisation, ventilation, réglages d'altitude, de taux, de température et de désembuage.
- Switch : éclairage extérieur, commandes de dégivrage / antigivre, séparateur inertiel et test des voyants.
- Options : bascule FR / EN, Mode Nuit, plein écran, maintien de l'écran allumé et retour haptique optionnel.

Pilotage direct et matériel physique :
- Fonction annexe : le PFD zoomé propose un bouton permettant d'afficher ou masquer un manche 2D, une manette des gaz et un palonnier. Il s'agit d'une fonction secondaire de dépannage et non de l'objectif principal de l'application, qui reste dédiée à l'avionique, au pilote automatique, aux radios, au suivi moteur, à la pressurisation, à l'éclairage et au dégivrage.
- Conflits possibles avec un hardware : l'utilisation simultanée des commandes tactiles et d'un joystick, yoke, palonnier ou quadrant de gaz branché sur le PC peut générer des ordres contradictoires dans MSFS 2024, en particulier sur l'axe des gaz.
- Solutions recommandées :
  - Conserver le matériel physique pour les axes de vol (manche, palonnier, gaz) et utiliser ARC pour le pilote automatique, les radios et les systèmes.
  - Pour utiliser les commandes tactiles sur la tablette, débrancher le périphérique concerné ou utiliser un profil de commandes MSFS sans ces axes assignés.
  - En cas de fluctuations liées à une manette des gaz physique, ajouter une légère zone morte dans les réglages de sensibilité de MSFS 2024.

Prérequis (connexion au simulateur) :
- Microsoft Flight Simulator 2024 et le Black Square TBM 850
- PC Windows et tablette/téléphone sur le même réseau Wi-Fi local
- Python 3 sur le PC et le module MobiFlight WASM installé dans le dossier Community de MSFS 2024

Mise en route :
1. Ouvrez l'adresse de l'application sur la tablette : https://remote-cockpit-tbm850.ai.studio
2. Sur le PC Windows, ouvrez l'onglet Install et suivez le tutoriel intégré pour télécharger et exécuter les deux fichiers nécessaires (tbm850_bridge.py et Lancer_Bridge_TBM850.bat).
3. Chargez le Black Square TBM 850 dans MSFS 2024.
4. Sur la tablette, saisissez l'adresse IP locale affichée dans la fenêtre du PC puis connectez-vous.

Confidentialité et transparence :
- Les deux fichiers PC sont des scripts en texte lisible (aucun exécutable compilé).
- Les échanges restent limités à votre réseau Wi-Fi local ; aucun compte, service cloud ou suivi d'activité n'est utilisé.
