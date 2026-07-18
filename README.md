# 🚀 Cookie Proxy - Render.com

Serveur proxy de cookies déployable sur **Render.com** (gratuit).

## 🎯 Fonctionnement

```
1. Collez vos cookies (format Netscape)
2. Le serveur stocke la session
3. Génère un lien: https://votre-app.onrender.com/go/TOKEN
4. Quelqu'un clique → Cookies définis → Redirection vers le site
```

## 🚀 Déploiement sur Render

### Étape 1 : Créer un compte
- Allez sur [render.com](https://render.com)
- Inscrivez-vous (gratuit)

### Étape 2 : Créer un Web Service
1. Dashboard → **New +** → **Web Service**
2. Connectez votre **GitHub** OU uploadez les fichiers

### Étape 3 : Configuration
```
Name: cookie-proxy
Runtime: Node
Build Command: npm install
Start Command: node server.js
Plan: Free
```

### Étape 4 : Déployer
- Cliquez **Create Web Service**
- Attendez le déploiement (2-3 minutes)
- Votre URL : `https://cookie-proxy-xxx.onrender.com`

## 📖 Utilisation

### 1. Récupérer les cookies
**Avec Cookie-Editor (Chrome/Firefox):**
1. Allez sur le site (ex: Netflix)
2. Cliquez l'icône Cookie-Editor
3. **Export** → **Netscape**
4. Copiez le texte

### 2. Générer le Magic Link
1. Allez sur `https://votre-app.onrender.com`
2. Collez les cookies
3. Cliquez **"GÉNÉRER LE MAGIC LINK"**
4. Copiez le lien

### 3. Partager
Envoyez le lien. Quand quelqu'un clique:
- ✅ Cookies transférés
- ✅ Redirection vers le site
- ✅ Connecté automatiquement!

## 📁 Fichiers

```
cookie-proxy-render/
├── server.js          # Serveur Express (production)
├── package.json       # Dépendances + engines
├── render.yaml        # Config Render (optionnel)
├── public/
│   └── index.html     # Interface
└── README.md
```

## 🔧 Configuration Render (render.yaml)

Le fichier `render.yaml` permet le déploiement en un clic:

```yaml
services:
  - type: web
    name: cookie-proxy
    runtime: node
    plan: free
    buildCommand: npm install
    startCommand: node server.js
```

## 🔐 Sécurité

- Token aléatoire 16 bytes (Crypto)
- Max 1000 sessions (auto-cleanup)
- Pas de persistance (redémarrage = reset)
- Trust proxy activé pour Render

## ⚠️ Limitations

- **HttpOnly** cookies : non transférables (sécurité navigateur)
- **Secure** cookies : nécessitent HTTPS (Render gère ça)
- Free tier : s'endort après 15 min d'inactivité
- Usage éducatif/personnel uniquement

---
🚀 Déployé sur Render = Lien magique accessible partout!
