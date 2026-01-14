# Financial Advisory Mobile App - Durga Financial Services

## Overview
A professional financial advisory mobile application built with Expo/React Native for comprehensive portfolio management and transaction capabilities.

## Project Status
- **Current Phase**: Dashboard Enhancement & Family Portfolio
- **Last Updated**: January 14, 2026
- **Compliance**: AMFI Registered Mutual Fund Distributor

## Recent Changes
- **Family/Group Portfolio Feature**: Added ability to view portfolios for individual family members or consolidated group view
- Created FamilyContext for managing family member data and selection
- Updated portfolio API to use `svc=portfolio&rep=f` for detailed transaction data
- Dashboard redesign with new hero section showing: Current Market Value, Net Gain, WT Avg Days, Absolute Return, XIRR, Net Investment breakdown
- Added member dropdown selector for Group Heads to switch between consolidated and individual views
- Backend calculations: Net Investment, Net Gain, Absolute Return, Weighted Average Days

## Authentication System

### Dual Authentication Methods
1. **Mobile OTP Login** (New or Existing Users)
   - External API: `{{baseurl}}/finnsys/app/master.login.asp?mob=xxx&otp=xxx&...`
   - Send OTP: POST /api/auth/send-otp (mobile number)
   - Verify OTP: POST /api/auth/verify-otp (mobile, otp, optional invid)
   - Handles single user (auto-login) and multiple users (investor selection)

2. **Username/Password Login** (Existing Users Only)
   - External API: `{{baseurl}}/finnsys/app/master.service.asp?log=xxx&pwd=xxx&svc=pandl&tojson=1`
   - POST /api/auth/login (username, password)
   - Response Codes:
     - `-1`: Login Error (show error message)
     - `0`: No Portfolio (route to No AUM Dashboard)
     - `1`: Success (proceed to post-login flow)

### Post-Login Flow
1. After successful authentication → **Client Details Landing Page**
   - Display all client profile fields (name, PAN, mobile, DOB, email)
   - **Field Editability Logic**:
     - Fields with '-' or blank value → EDITABLE (user must fill)
     - Fields with actual data (no '-') → READ-ONLY (display only)
   - User fills missing fields and confirms → Call update API if any editable fields
   - Then check portfolio status via svc=pandl → Route to appropriate dashboard
2. If hasPortfolio = true → Main Dashboard
3. If hasPortfolio = false (code 0) → No AUM Dashboard

### Investor Update API
- **Endpoint**: POST /api/investor/update
- **Purpose**: Update investor details for fields that have '-' or blank values
- **Backend call**: svc=updateinvestor with invid and field values
- **Called when**: User submits ClientDetailsLanding with editable fields

### User Session Management
- User credentials stored in AsyncStorage for convenience (per user preference)
- AuthContext provides: user data, login/logout, hasPortfolio state
- Automatic session restoration on app restart

### Investor Selection (Multiple Users - OTP Flow)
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
- **OTPVerificationScreen**: 4-digit OTP input with auto-focus, resend timer
- **InvestorSelectionScreen**: Radio button list of investors for same mobile number (first pre-selected)
- **UsernamePasswordLoginScreen**: Alternative login method
- **OrderStatusScreen**: Transaction orders with filter tabs (All, Pending, Authorized, Processed, Rejected)
- **NSEAuthorizationScreen**: WebView for NSE gateway authorization

## API Endpoints

### Authentication
- `POST /api/auth/send-otp` - Send OTP to mobile number
- `POST /api/auth/verify-otp` - Verify OTP and login
- `POST /api/auth/login` - Username/password login

### Family/Group
- `GET /api/family?usr=&pwd=` - Fetch family group members
  - Returns: groupId, groupName, members[], isGroupHead
  - If isGroupHead=true, user can view consolidated or individual member portfolios

### Portfolio
- `GET /api/portfolio?usr=&pwd=&invid=` - Fetch portfolio data with detailed transaction info
  - invid=0 or omitted: Consolidated group data (for group heads)
  - invid=<member_id>: Individual member's portfolio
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

## Theme Colors (Professional Teal & Green)
- **Primary (Teal)**: #0A4D68
- **Accent (Green)**: #00C896
- **Success**: #00C896
- **Danger**: #F6465D
- **Background Root**: #FFFFFF (light mode)
- **Card Background**: #FFFFFF with subtle border (#E2E8F0)
- **Text Primary**: #1A202C
- **Text Secondary**: #718096
- **Chart Colors**: ['#0A4D68', '#00C896', '#127BA3', '#8B5CF6', '#EC4899', '#F59E0B']

## User Preferences
- Light theme with clean white backgrounds
- NO grey fills on cards - use white with subtle borders only
- Professional financial app aesthetic
- User credentials saved for convenience (not requiring re-login)
- Inline error states with visual boxes (NOT Alert.alert - doesn't work on React Native Web)
- Percentages must show 2 decimal places (e.g., 88.20% not 88.2%)

## Dashboard Layout & Sections

### Header Configuration
- Transparent header with NO title text
- User avatar displayed on right side of header
- Pull-to-refresh enabled on entire dashboard

### Section 1: Hero Card
- **Label**: "Total Portfolio Value"
- **Main Value**: Total current value (sum of all holdings' currval)
- **Subtext Row**: Invested Cost with CAGR in brackets
  - Shows: `₹X.XX L (+X.XX%)` format
  - Invested Cost = sum of all holdings' purcost
  - CAGR comes from API root level `cagr` field (NOT calculated from holdings)
  - Color: Green if positive, red if negative
  - Icon: trending-up or trending-down based on CAGR sign
  - Label: "Invested Cost"

### Section 2: Allocation Chart Card
- **Title**: Dropdown selector (tap to change view)
- **Views Available**:
  - Asset Allocation (groups by `assettype` field)
  - Sub Asset Allocation (groups by `schemetype` field)
  - AMC Allocation (groups by `amc_name` field)
- **Chart**: Donut chart (140px size, 24px stroke width)
- **Legend**: Shows top 6 categories with name, color dot, and percentage (2 decimals)
- **Calculation**: Sum currval by group, divide by total to get percentage

### Section 3: Performance Line Chart
- **Title**: "Performance (YTD)"
- **Display**: Line chart showing monthly performance
- **Note**: Currently uses placeholder data (to be connected to actual performance API)

### Section 4: Stats Grid (2x2)
1. **Folios**: Count of holdings in portfolio
2. **Gains**: Total P&L (sum of all holdings' `pl` field)
   - Green if positive, red if negative
3. **Unrealised CAGR (p.a)**: From API root level `cagr` field
4. **Risk Level**: Calculated based on equity percentage:
   - ≥80% equity = "Aggressive"
   - ≥60% equity = "Moderate-High"
   - ≥40% equity = "Moderate"
   - ≥20% equity = "Conservative"
   - <20% equity = "Very Low"

## API Data Fields & Calculations

### Portfolio API Response Structure
```json
{
  "success": true,
  "cagr": "12.50%",     // Root-level CAGR (use this, not calculated)
  "holdings": [...]      // Array of holdings
}
```

### Holding Object Fields
| Field | Type | Description |
|-------|------|-------------|
| `inv_id` | number | Investor ID |
| `inv_name` | string | Investor name |
| `schemename` | string | Scheme/fund name |
| `currval` | string | Current market value (with commas, e.g., "1,00,000") |
| `purcost` | string | Purchase/invested cost |
| `pl` | string | Profit/Loss (gain or loss) |
| `abs` | string | Absolute return percentage |
| `cagr` | string | Individual holding CAGR (not used for portfolio CAGR) |
| `xirr` | string | XIRR percentage |
| `balunits` | number | Balance units |
| `currnav` | string | Current NAV |
| `folio` | string | Folio number |
| `assettype` | string | Asset type (Equity, Debt, Hybrid, etc.) |
| `schemetype` | string | Scheme type/category (Large Cap, Flexi Cap, etc.) |
| `amc_id` | number | AMC identifier |
| `amc_name` | string | AMC/Fund house name |

### Value Parsing
- All monetary values come as strings with commas (e.g., "1,00,000")
- Use `parseNumber()` to clean: remove commas, remove %, convert to float
- Handle undefined/null values gracefully (return 0)

### Currency Formatting Rules
| Range | Format | Example |
|-------|--------|---------|
| ≥1 Crore | `₹X.XX Cr` | ₹2.50 Cr |
| ≥1 Lakh | `₹X.XX L` | ₹73.87 L |
| ≥1000 | `₹X.XX K` | ₹25.50 K |
| <1000 | `₹X` | ₹950 |

### Percentage Formatting
- Always show 2 decimal places
- Prefix with + for positive values
- Format: `+12.50%` or `-5.25%`

## External APIs

### Finnsys API Base URL
- **Base URL**: `https://portfolio.honeymoneydhani.com/finnsys/app`
- **Standard Format**: `{{baseurl}}/finnsys/app/master.service.asp?log=xxx&pwd=xxx&svc=xxx&tojson=1`

### Authentication (Mobile OTP - New/Existing Users)
- **Full URL**: `{{baseurl}}/finnsys/app/master.login.asp?mob=xxx&otp=xxx&dtyp=I&dver=2.0&dbn=17&did=xxx`
- **Flow**: Send OTP → Verify OTP → Handle single/multiple users

### Authentication (Username/Password - Existing Users Only)
- **Full URL**: `{{baseurl}}/finnsys/app/master.service.asp?log=xxx&pwd=xxx&svc=pandl&tojson=1`
- **Response Codes**:
  - `-1`: Login Error
  - `0`: No Portfolio (No AUM Dashboard)
  - `1`: Success

### Portfolio Data (P&L)
- **Full URL**: `{{baseurl}}/finnsys/app/master.service.asp?log=xxx&pwd=xxx&svc=pandl&tojson=1`
- **Folio View**: `{{baseurl}}/finnsys/app/master.service.asp?log=xxx&pwd=xxx&svc=pandlbyfolio&tojson=1`

### Cart Management
- **Get Cart**: `{{baseurl}}/finnsys/app/master.service.asp?svc=getcart&invid=xxx&...`
- **Add Cart**: `{{baseurl}}/finnsys/app/master.service.asp?svc=addcart&invid=xxx&...`
- **Delete Cart**: `{{baseurl}}/finnsys/app/master.service.asp?svc=delcart&invid=xxx&cartid=xxx&...`
- **Submit Cart**: `{{baseurl}}/finnsys/app/master.service.asp?svc=submitcart&invid=xxx&...`

### NSE Transaction Gateway
- **Base URL**: `http://api.finnsysonline.com:81`
- **Orders**: `/finnsysapi/api/riaordersdl`
- **Auth URL**: `/finnsysapi/api/riagetauthurl`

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
