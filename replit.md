# Financial Advisory Mobile App - Durga Financial Services

## Overview
This project is a professional mobile application (Expo/React Native) for Durga Financial Services, an AMFI Registered Mutual Fund Distributor. Its core purpose is to provide clients with comprehensive portfolio management, transaction capabilities, and a seamless investment experience. Key features include family/group portfolio views, transaction order management, and a user-friendly interface for tracking investments and financial goals. The app aims to enhance client engagement and streamline financial advisory services.

## User Preferences
- Light theme with clean white backgrounds
- NO grey fills on cards - use white with subtle borders only
- Professional financial app aesthetic
- User credentials saved for convenience (not requiring re-login)
- Inline error states with visual boxes (NOT Alert.alert - doesn't work on React Native Web)
- Percentages must show 2 decimal places (e.g., 88.20% not 88.2%)
- Currency amounts: Use Crore (Cr) with 4 decimal places for values ≥ 1 Cr (e.g. 5.0306 Cr), Lakhs (L) with 4 decimal places for values ≥ 1 L (e.g. 54.3365 L). Values below 1 L show as plain rupees with no suffix and no decimals (e.g. ₹5,000). The 4 decimal places allow clients to see upside in the thousands and reconcile precisely against statements. (Ledger/transaction report formatters keep 2-decimal paise precision below 1 L.)

## System Architecture

### Authentication
The application supports dual authentication: Mobile OTP for new/existing users and Username/Password for existing users. Session management uses AsyncStorage. Post-login, users are routed based on their portfolio status. A 4-digit MPIN system provides quick, secure access after initial login, with a reset flow and security measures (e.g., auto-logout after 5 failed attempts). MPINs are stored in Redis with a 365-day TTL.

### Navigation
A `RootStackNavigator` conditionally renders `AuthStack` (unauthenticated) or `MainTabs` (authenticated). `MainTabs` is a bottom tab navigator accessing Dashboard, Targets, Screener, PortfolioXRay, Reports, and Accounts.

### UI/UX and Design
The app supports dark/light/system modes via `ThemeContext` (persisted in AsyncStorage). It employs a professional financial aesthetic:
- **Colors**: Primary Teal (`#0A4D68`), Accent Green (`#00C896`), Success (`#22C55E`), Danger (`#E63946`). Semantic colors are used for profit/loss.
- **Gradients**: Primary and success gradients are used for hero sections and CTAs.
- **Elevation**: `Elevation.sm`/`Elevation.md` for card depth.
- **Dark mode**: Features deep backgrounds (`#0B0F14`, `#121821`, `#1E293B`) while maintaining primary color consistency.
- Cards use white with soft borders (`#E2E8F0`).

### Key Features
- **Family/Group Portfolio**: View individual or consolidated family member portfolios, with group heads able to switch views.
- **Goal Progress Tracker**: Displays dual progress bars for Tenure Completed % and Goal Achieved % on GoalCards, with color-coded indicators.
- **Dashboard**: Redesigned hero section with key metrics (CMV, Net Gain, XIRR) and interactive allocation charts.
- **Portfolio Data**: Detailed holdings information including value, cost, P/L, and CAGR.
- **Order Management**: Cart functionality for transactions (add, remove, checkout) and order status tracking.
- **NSE Integration**: In-app WebView for transaction authorization via NSE gateway.
- **Reports**: SIP, STP, and SWP ledger reports are available. Capital Gain Tax Report is available for individual members only, with detailed tax classification, FIFO cost matching, and grandfathering for equity purchases.

### Data Handling & Formatting
Monetary values are formatted (`₹X.XX Cr/L/K`), percentages display two decimal places, and risk levels are dynamically calculated based on equity percentage.

### API Parameter Reference — Family Member Selection
The application handles three modes for API calls based on user selection:
- **Self / Group Head**: No extra parameters, APIs default to the logged-in user.
- **Specific Member**: `invid` parameter is passed for individual member data.
- **Consolidated Group**: `group_id` parameter is passed for combined family data.
Some APIs are restricted to individual members (e.g., Cart, Capital Gain Tax, Goals).

### Caching Strategy
A multi-layered caching strategy is employed:
- **Backend Redis Cache**: For portfolio data (6 hours), transaction data (24 hours), family/investor data (24 hours), scheme master (7 days), and dynamic data like cart/notifications (5 minutes). Daily auto-refresh occurs at 12:05 AM IST.
- **Frontend React Query Cache**: `staleTime` of 30 minutes for most queries, shorter for dynamic data.
- **Background Pre-loading**: On login, portfolio, SIP, and family data are pre-loaded asynchronously to improve perceived dashboard load times.
This strategy leverages the daily update cycle of NAV data for aggressive caching and improved responsiveness.

## External Dependencies

### Finnsys API
- **Base URL**: `https://portfolio.honeymoneydhani.com/finnsys/app`
- **Services**: Authentication, Portfolio Data, Cart Management, Investor Updates, Family Group management, comprehensive Goal Management (listing, detail, creation, deletion, mapping, tracking), and Goal Investments.

### NSE Transaction Gateway
- **Base URL**: `http://api.finnsysonline.com:81`
- **Services**: Order submission and authorization URL generation.

### Finnsys Scheme Master API
- **URL**: `https://www.armfintech.com/mftools/json/master.scheme.php`
- **Purpose**: Provides master data for mutual fund schemes.

### MFAPI (NAV & Scheme Data)
- **Base URL**: `https://api.mfapi.in`
- **Services**: All schemes with latest NAV, schemes list, scheme search, NAV history for specific schemes (including date range), and latest NAV for a scheme. Used as primary source for screener data.

### Internal Master Data
- `amc_master` (55 records)
- `asset_type_master` (9 records)
- `sub_asset_type_master` (72 records)
- `transaction_type_master` (50 records)
- `scheme_master` (2,996 Growth schemes, linked to MFAPI via `mapping_code`)
- `mfapi_nav_data` (PostgreSQL): Local copy of MFAPI scheme NAV data. Populated via admin panel (`/admin/nav-data`). Used as primary source for screener; falls back to `scheme_master` if empty. Refresh daily via admin endpoint `POST /api/admin/refresh-nav-data`.
- `goal_mappings` table (PostgreSQL): Stores mapped schemes for goals due to Finnsys API limitations.

### Admin Panel Pages
- `/admin/money-mysteries` — Manage Money Mysteries blog entries
- `/admin/nav-data` — Manage MFAPI NAV data (view status, trigger daily refresh)