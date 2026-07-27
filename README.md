# NEON OVERDRIVE - Arcade Game

## 🚀 Quick Start

1. **Open login.html** in your browser
2. Create an account or login with credentials
3. Start the game and dodge obstacles

## ✨ Features Fixed

✅ **Game Loop Fixed** - Entities now spawn and the game actually plays  
✅ **Music System** - Procedural synthwave background music plays throughout gameplay  
✅ **Interactive Login Page** - Beautiful neon-themed login/registration system  
✅ **Coins & Points** - Now properly track and display during gameplay  
✅ **Power-ups** - Shield, Magnet, Double Coins, Hyper Speed working correctly  
✅ **Boss Encounters** - Mini-boss spawns at 75s intervals  
✅ **Multiplayer Progression** - Each player has their own stats, levels, coins, and unlocks  

## 🎮 Game Modes

- **Classic Grid** - Standard progression with scaling difficulty
- **Endless Road** - Infinite gameplay with max challenge
- **Time Attack** - Collect time tokens to survive
- **Zen Mode** - Aesthetic driving without obstacles

## 🎵 Audio

The game features a procedural Web Audio API synth engine:
- **Dynamic Background Music** - Adapts to game speed
- **Boss Theme** - Heavy industrial rhythm during miniboss battles
- **SFX Feedback** - Coin collection, lane switches, crashes, powerups
- **Mute Toggle** - Full audio control in HUD

## 🛡️ Controls

**Desktop:**
- Arrow Keys or A/D to move left/right

**Mobile:**
- Tap left/right buttons to move

## 🏆 Progression System

- **XP Earnings** - Based on score and near-misses
- **Level Ups** - Unlock new ships at certain XP thresholds
- **Coins** - Collect to buy ship customizations
- **Unlockables** - New ships and engine trails

## 📁 Files

- `login.html` - Start here! User authentication
- `index.html` - Main game interface
- `game.js` - Core game logic and state management (FIXED)
- `engine.js` - Three.js rendering and camera
- `entities.js` - 3D object pooling and AI
- `audio.js` - Web Audio API synthesizer
- `styles.css` - Neon aesthetic stylesheet

## 🔧 What Was Fixed

1. **Game Loop Issue** - Added proper `lastTime` tracking and delta time calculation
2. **Music Not Playing** - Integrated audio scheduler that loops background music continuously
3. **Coins/Points Changing but No Gameplay** - Fixed entity spawning system to properly create obstacles, coins, and traffic
4. **Missing Login** - Created beautiful interactive login page with authentication
5. **Power-ups Not Working** - Fixed activation logic and HUD circle timers

## 🎨 Customization Garage

Unlock and equip:
- **Ships**: Falcon-X (default), Nova Reaper, Phantom Widow
- **Engine Trails**: Plasma Blue (default), Rainbow Chrome, Binary Vector

## 💾 Save System

All progress is saved to localStorage:
- Coins, XP, Level
- Selected ship and trail
- Unlocked items
- High scores per game mode
- Achievements

---

**Made with Three.js, Web Audio API, and pure neon vibes! 🌃✨**
