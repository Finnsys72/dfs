# Financial Advisory Mobile App - Durga Financial Services

## Overview
A professional financial advisory mobile application built with Expo/React Native for comprehensive portfolio management and transaction capabilities.

## Project Status
- **Current Phase**: Authentication & API Integration
- **Last Updated**: January 12, 2026
- **Compliance**: AMFI Registered Mutual Fund Distributor

## Recent Changes
- Implemented dual authentication (Mobile OTP + Username/Password)
- Created AuthContext for persistent user session storage
- Added portfolio API endpoints (P&L, folio-wise breakdown)
- Added cart management API endpoints (get/add/delete/checkout)
- Implemented 6-tab navigation structure
- Created Order Status screen under Reports & MIS
- Added NSE Authorization WebView for transaction authorization

## Authentication System

### Dual Authentication Methods
1. **Mobile OTP Login**
   - Send OTP: POST /api/auth/send-otp (mobile number)
   - Verify OTP: POST /api/auth/verify-otp (mobile, otp, optional invid)
   - Handles single user (auto-login) and multiple users (investor selection)

2. **Username/Password Login**
   - POST /api/auth/login (username, password)

### User Session Management
- User credentials stored in AsyncStorage for convenience (per user preference)
- AuthContext provides: user data, login/logout functions, isAuthenticated state
- Automatic session restoration on app restart

### Investor Selection (Multiple Users)
- When mobile number has multiple investors, show selection screen
- Display investor name, PAN (masked), and KYC status
- User selects one to continue login

## Project Architecture

### Navigation Structure
```
RootStackNavigator
├── AuthStack (when not authenticated)
│   ├── MobileOTPLogin
│   ├── OTPVerification
│   ├── InvestorSelection
│   └── UsernamePasswordLogin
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
- **MobileOTPLoginScreen**: Phone input with country code, OTP request
- **OTPVerificationScreen**: 6-digit OTP input with auto-focus, resend timer
- **InvestorSelectionScreen**: List of investors for same mobile number
- **UsernamePasswordLoginScreen**: Alternative login method
- **OrderStatusScreen**: Transaction orders with filter tabs (All, Pending, Authorized, Processed, Rejected)
- **NSEAuthorizationScreen**: WebView for NSE gateway authorization

## API Endpoints

### Authentication
- `POST /api/auth/send-otp` - Send OTP to mobile number
- `POST /api/auth/verify-otp` - Verify OTP and login
- `POST /api/auth/login` - Username/password login

### Portfolio
- `GET /api/portfolio?usr=&pwd=` - Fetch P&L holdings data
- `GET /api/portfolio/folio?usr=&pwd=` - Fetch folio-wise breakdown

### Cart Management
- `GET /api/cart?invid=` - Get cart items
- `POST /api/cart/add` - Add item to cart
- `DELETE /api/cart/:cartId?invid=` - Remove item from cart
- `POST /api/cart/checkout` - Submit cart (place order)

### Orders
- `GET /api/orders` - Fetch user's transaction orders (7-day range)
- `POST /api/orders/get-auth-url` - Generate NSE authorization URL

## Transaction Types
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
- User credentials saved for convenience (not requiring re-login)

## External APIs

### Portfolio Data (P&L)
- **Base URL**: portfolio.honeymoneydhani.com/finnsys/app/Portfolio
- **Services**: master.service.asp
- **Endpoints**: svc=pandl (holdings), svc=pandlbyfolio (folio view)

### Cart Management
- **Base URL**: portfolio.honeymoneydhani.com/finnsys/app
- **Services**: master.service.asp
- **Endpoints**: svc=getcart, svc=addcart, svc=delcart, svc=submitcart

### Authentication
- **Base URL**: portfolio.honeymoneydhani.com/finnsys/app
- **Login**: master.login.asp

### Transaction Gateway
- **Base URL**: api.finnsysonline.com:81
- **Orders**: /finnsysapi/api/riaordersdl
- **Auth URL**: /finnsysapi/api/riagetauthurl

### Other Services
- **Masters**: armfintech.com/mftools
- **Scheme Data**: api.mfapi.in

## Device Parameters (for API calls)
```
dtyp: "I" (iOS)
dver: "2.0"
dbn: "17"
did: "ADCED4E4-0000-0000-0000-02C21A1CF40C"
```

## NSE Integration
- Member ID, API Key, API Secret, Username stored as server secrets
- 7-day date range for order queries
- WebView-based authorization flow

## Post-Authorization Flow
1. Cart checkout → Success modal
2. "Authorise Now" → NSEAuthorizationScreen (WebView)
3. On WebView close → Reports & MIS → Order Status
4. "I will do it later" → Screener page

## Important Files
- `client/contexts/AuthContext.tsx` - User session management
- `client/screens/MobileOTPLoginScreen.tsx` - OTP login UI
- `client/screens/OTPVerificationScreen.tsx` - OTP verification
- `client/screens/InvestorSelectionScreen.tsx` - Multiple user selection
- `client/screens/UsernamePasswordLoginScreen.tsx` - Password login
- `client/navigation/AuthStackNavigator.tsx` - Auth navigation
- `server/routes.ts` - All API endpoints
