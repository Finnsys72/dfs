# Financial Advisory Mobile App

## Overview
A professional financial advisory mobile application built with Expo/React Native for portfolio management and transaction capabilities.

## Project Status
- **Current Phase**: Order Status & Navigation Implementation
- **Last Updated**: January 12, 2026

## Recent Changes
- Implemented 6-tab navigation structure (Dashboard, Targets, Screener, X-Ray, Reports, Account)
- Created Order Status screen under Reports & MIS section
- Added NSE Authorization WebView screen for transaction authorization
- Updated theme with Binance-inspired dark design (#0B0E11 background, #F0B90B gold accent)

## Project Architecture

### Navigation Structure
```
RootStackNavigator
├── MainTabs (Bottom Tab Navigator - 6 tabs)
│   ├── DashboardTab → DashboardStackNavigator
│   ├── TargetsTab → TargetsStackNavigator
│   ├── ScreenerTab → ScreenerStackNavigator
│   ├── PortfolioXRayTab → PortfolioXRayStackNavigator
│   ├── ReportsTab → ReportsStackNavigator
│   │   └── OrderStatus
│   └── AccountsTab → AccountsStackNavigator
├── Modal
└── NSEAuthorization (fullScreenModal)
```

### Key Screens
- **OrderStatusScreen**: Displays transaction orders with filter tabs (All, Pending, Authorized, Processed, Rejected)
- **NSEAuthorizationScreen**: WebView for NSE gateway authorization with automatic navigation to Order Status on close

### API Endpoints
- `GET /api/orders` - Fetch user's transaction orders
- `POST /api/orders/get-auth-url` - Generate NSE authorization URL

### Transaction Types
| Type | Code | Description |
|------|------|-------------|
| Lumpsum | PUR | One-time purchase |
| Redemption | RED | Sell units |
| Switch | SWH_REG | Switch between schemes |
| SIP | XSIP_REG | Systematic Investment Plan |

## Theme Colors (Binance-Inspired Dark)
- **Background Root**: #0B0E11
- **Background Card**: #1E2329
- **Primary (Gold)**: #F0B90B
- **Success**: #0ECB81
- **Danger**: #F6465D
- **Text Primary**: #EAECEF
- **Text Secondary**: #848E9C

## User Preferences
- Dark theme preferred
- Professional financial app aesthetic
- Binance-inspired design language

## External APIs (Documented)
- **Client Data**: portfolio.honeymoneydhani.com
- **Transaction Gateway**: api.finnsysonline.com:81
- **Masters**: armfintech.com/mftools
- **Scheme Data**: api.mfapi.in

## Post-Authorization Flow
1. Cart checkout → Success modal
2. "Authorise Now" → NSEAuthorizationScreen (WebView)
3. On WebView close → Reports & MIS → Order Status
4. "I will do it later" → Screener page
