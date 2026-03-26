# Financial Advisory Mobile App - Durga Financial Services

## Overview
This project is a professional financial advisory mobile application built using Expo/React Native. It provides comprehensive portfolio management, transaction capabilities, and aims to offer a seamless experience for clients of Durga Financial Services, an AMFI Registered Mutual Fund Distributor. The application focuses on delivering a user-friendly interface for managing investments, including features like family/group portfolio views and transaction order management.

## User Preferences
- Light theme with clean white backgrounds
- NO grey fills on cards - use white with subtle borders only
- Professional financial app aesthetic
- User credentials saved for convenience (not requiring re-login)
- Inline error states with visual boxes (NOT Alert.alert - doesn't work on React Native Web)
- Percentages must show 2 decimal places (e.g., 88.20% not 88.2%)

## System Architecture

### Authentication
The application supports dual authentication methods: Mobile OTP login for new and existing users, and Username/Password login for existing users. A post-login flow ensures client details are complete, routing users to either the main dashboard or a "No AUM" dashboard based on portfolio status. Session management uses AsyncStorage for user convenience.

### MPIN (4-digit PIN) Authentication
After first login, users are prompted to set a 4-digit MPIN for quick app access. On subsequent app opens, the MPIN lock screen is shown instead of full login. The flow includes:
- **MPINSetupScreen**: Set 4-digit PIN after first login (can skip)
- **MPINLockScreen**: Enter PIN to unlock on app reopen (auto-submits on 4th digit)
- **Forgot PIN**: Re-authenticate with password to reset MPIN
- **Security**: 5 failed attempts triggers auto-logout; weak PINs (0000, 1234, etc.) blocked
- **Storage**: MPIN stored in Redis with 365-day TTL via `/api/mpin/set`, `/api/mpin/verify`, `/api/mpin/check`, `/api/mpin/reset` endpoints
- **State**: AuthContext manages `hasMpin`, `isMpinLocked`, `needsMpinSetup` states with AsyncStorage persistence

### Navigation
The application uses a `RootStackNavigator` with conditional rendering for `AuthStack` (unauthenticated) and `MainTabs` (authenticated). `MainTabs` is a bottom tab navigator providing access to Dashboard, Targets, Screener, PortfolioXRay, Reports, and Accounts.

### UI/UX and Design
The app supports **dark/light/system mode** via `ThemeContext` with a toggle in the Accounts screen (Appearance section). Theme is persisted in AsyncStorage. The design uses a professional financial aesthetic with:
- **Colors**: Primary Teal `#0A4D68`, Accent Green `#00C896`, Success `#22C55E` (distinct from accent), Danger `#E63946`
- **Semantic colors**: `Semantic.profit` (#22C55E), `Semantic.loss` (#E63946), `Semantic.neutral` (#64748B)
- **Gradients**: `Gradients.primary` (teal-to-blue), `Gradients.success` (mint-to-green) — used on Dashboard hero card and CTA buttons
- **Elevation**: `Elevation.sm` / `Elevation.md` for card depth
- **Dark mode**: Deep backgrounds (`#0B0F14`, `#121821`, `#1E293B`), consistent primary color across modes
- Cards use white with soft borders (`#E2E8F0`). Error states handled inline with visual boxes.

### Key Features
- **Family/Group Portfolio**: Allows viewing individual family member portfolios or a consolidated group view. Group heads can switch between views.
- **Goal Progress Tracker**: Always-visible dual progress bars on GoalCard showing Tenure Completed % (time elapsed vs total tenure, amber at ≥75%) and Goal Achieved % (current value vs target amount, green/amber color-coded). Includes Achieved/Remaining amounts below the goal progress bar. Calculated from `start_date` and target year.
- **Dashboard**: Features a redesigned hero section with key metrics (Current Market Value, Net Gain, WT Avg Days, Absolute Return, XIRR, Net Investment) and interactive allocation charts (Asset, Sub-Asset, AMC).
- **Portfolio Data**: Displays holdings with detailed transaction information, including current value, purchase cost, profit/loss, and CAGR.
- **Order Management**: Enables cart management for transactions (add, remove, checkout) and viewing order status with filtering capabilities.
- **NSE Integration**: Facilitates transaction authorization via an embedded WebView for NSE gateway.

### SIP/STP/SWP Reports
- **SIP Report** and **STP Report** in Reports menu navigate to `SIPDetailsScreen` with `initialTab` route param ('SIP' or 'STP')
- **SWP Ledger** is a filtered version of FY Ledgers showing only SWP-flagged folios
- Backend `/api/fy-ledger?swp_only=1` fetches portfolio data to identify SWP folios, then filters transaction entries
- `SWPLedgerScreen` is a thin wrapper passing `swpOnly={true}` to `FYLedgersScreen`
- All three appear at the top of the Reports menu with consistent styling (green/blue/orange icons)

### Capital Gain Tax Report
- **Individual member only** — disabled/blocked when "All Members" (group view) is selected
- **Tax classification** driven by `sub_asset_type_master` table columns: `tax_treatment` (equity/debt), `ltcg_threshold_days`, `stcg_rate`, `ltcg_rate`
- **`schemetypeid`** from `gettxns` maps to `sub_asset_id` in `sub_asset_type_master` for tax rules
- **FIFO cost matching** — purchase lots consumed oldest-first per folio+scheme
- **Grandfathering** — for equity purchases before Feb 1, 2018: Cost of Acquisition = `min(saleNav, max(purchaseNav, fmvJan31_2018))` using MFAPI historical NAV
- **Three tax buckets**: Equity LTCG @ 12.5% (with ₹1.25L exemption), Equity STCG @ 20%, Debt at Slab Rate
- **Formatting**: NAV 4 decimal places, units 3 decimal places, amounts 2 decimal places
- **Cache key**: `capital-gains-v2` (6-hour TTL)

### Data Handling & Formatting
- Monetary values are parsed from strings with commas and formatted to `₹X.XX Cr/L/K` based on magnitude.
- Percentages are consistently displayed with two decimal places and a sign prefix.
- Risk levels are dynamically calculated based on equity percentage in the portfolio.

## External Dependencies

### Finnsys API
- **Base URL**: `https://portfolio.honeymoneydhani.com/finnsys/app`
- **Services**:
    - Authentication: Mobile OTP (`master.login.asp`), Username/Password (`master.service.asp?svc=pandl`)
    - Portfolio Data (`master.service.asp?svc=pandl`), Folio-wise data (`svc=pandlbyfolio`)
    - Cart Management (`svc=getcart`, `svc=addcart`, `svc=delcart`, `svc=submitcart`)
    - Investor Update (`svc=updateinvestor`)
    - Family Group (`svc=family`)
    - Goals List (`svc=mygoals`): Returns all goals as summary array — no gid parameter needed
    - Goal Detail (`svc=getgoal` with `gid`): Returns full detail for a single goal when user clicks on it
    - Goal Set (`svc=setgoal`): Create/update a goal
    - Goal Delete (`svc=deletegoal&deletegoal=1&gid=xxx`): Delete a goal, returns `code:1` on success with `gtot`
      - **`gid` (goal ID)** is returned in `mygoals` response for each goal
      - **`gid` is NOT the same as `groupId`** from the family API
      - Backend `/api/goals` uses `mygoals` for listing; `/api/goals/:gid` uses `getgoal` for detail
      - Only pass `invid` for family group members, NOT for the main logged-in user
    - Goal Mapping (`svc=goalmapping`, HTTP POST): Map/unmap folio+scheme to a goal
      - **Parameters**: `svc=goalmapping`, `log`, `pwd`, `todo` (1=map, 2=unmap), `gid`, `folio`, `scheme_id`
      - **NO `tojson`** and **NO `invid`** in this API
      - **Response**: code=1 success, code=0 already mapped (treat as success for map; treat as success for unmap)
      - Unmap (todo=2) removes only the specific folio+scheme_id passed — no need to re-map remaining
    - Goal Investments (`svc=goalinvestments&gid=xx`): Returns mapped schemes for a goal
      - **`invid` is required** when the selected client is a family member (not group head)
      - Response fields: `folio`, `scheme_id`, `scheme_name`, `bal_units`, `nav`, `nav_date`, `curr_val` (all snake_case)
      - Also stored locally in `goal_mappings` PostgreSQL table as backup
    - Goal Tracking (`svc=goaltracking&gid=xx`, HTTP POST): Returns annual tracking data per goal. Response: `annual_contr {target/actual}` (contribution), `annual_value {target/actual}` (fund value). Code 0 = no active goals for current FY, 1 = success
    - **Goal API response fields**: `gid`, `goal_name`, `goal_type` (1=Child's Education, 2=Child's Marriage, 3=Retirement, 4=Wealth Building), `goal_item` (1=Car, 2=Home, 3=Vacation, 4=Celebration, 5=Other — only for goal_type 4), `start_date` (dd-mmm-yyyy), `target_date`, `roi`, `roi_post_retirement`, `inflation_rate`, `life_exp`, `net_future_value` (Float, in lakhs), `annual_invest` (Float, in lakhs), `monthly_invest` (Float, in lakhs), `lumpsum_invest` (Float, in lakhs), `goal_mapped` (1=Mapped, 0=Not Mapped)

### Goal Mapping Feature
- **GoalMappedSchemesScreen**: Shows all folios/schemes mapped to a goal with folio, scheme name, units, NAV, current value, and percentage allocation
- **Map Scheme Flow**: FAB button opens modal with portfolio holdings picker (multi-select with search). Submits via `POST /api/goals/map-scheme` which calls Finnsys `goalmapping` API. After submission, cache is invalidated and mapped schemes list refreshes
- **GoalCard Icons**: Link icon (green) in header navigates to GoalMappedSchemesScreen; Eye icons next to "Actual Mapped SIP" and "Actual Mapped Corpus" values also navigate there
- **Unmap Scheme**: Each mapped scheme card has an X button; tapping shows confirmation "Are you sure you want to unmap this scheme from your Goal?" with Cancel/Yes, Unmap buttons. Calls `POST /api/goals/unmap-scheme` (Finnsys `goalmapping` with `todo=2`)
- **Backend endpoints**: `GET /api/goals/mapped-schemes` (fetch mapped schemes from local DB), `POST /api/goals/map-scheme` (map new scheme via Finnsys `todo=1` + save to local `goal_mappings` table), `POST /api/goals/unmap-scheme` (unmap via Finnsys `todo=2` + delete from local table)
- **Local storage**: `goal_mappings` table (user_email, gid, folio, scheme_id, investor_id) — used because Finnsys `goalInvestments` API is broken
- **Folio format**: Always strip `CM_` prefix before sending to Finnsys and before storing locally

### NSE Transaction Gateway
- **Base URL**: `http://api.finnsysonline.com:81`
- **Services**:
    - Order submission (`/finnsysapi/api/riaordersdl`)
    - Authorization URL generation (`/finnsysapi/api/riagetauthurl`)

### Finnsys Scheme Master API
- **URL**: `https://www.armfintech.com/mftools/json/master.scheme.php`
- **Purpose**: Provides master data for mutual fund schemes.

### MFAPI (NAV & Scheme Data)
- **Base URL**: `https://api.mfapi.in`
- **Services**:
    - All schemes with latest NAV (`/mf/latest`) — returns fundHouse, schemeCategory, schemeType, nav, date
    - All schemes list (`/mf`) — schemeCode, schemeName
    - Search schemes (`/mf/search?q=...`)
    - NAV history for specific schemes (`/mf/{schemeCode}`)
    - NAV history with date range (`/mf/{schemeCode}?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`)
    - Latest NAV for a scheme (`/mf/{schemeCode}/latest`)
- **Screener uses `/mf/latest` as primary source** — no Finnsys scheme_master dependency for screener
- **Scheme Details lookup**: Supports both Finnsys `schmId` (from portfolio) and MFAPI `schemeCode` (from screener)

### Internal Master Data
- `amc_master` (55 records)
- `asset_type_master` (9 records)
- `sub_asset_type_master` (72 records)
- `transaction_type_master` (50 records)
- `scheme_master` (2,996 Growth schemes, links to MFAPI via `mapping_code`)

## Caching Strategy

### Backend Redis Cache (server/routes.ts)
- **Portfolio data**: 6 hours (NAV updates once daily, sufficient freshness)
- **Transaction data**: 24 hours (historical data, rarely changes)
- **Family/Investor data**: 24 hours (rarely changes)
- **Scheme Master**: 7 days (static reference data)
- **Cart/Notifications**: 5 minutes (dynamic, user-changing data)
- **Daily auto-refresh**: All portfolio/transaction caches auto-cleared at 12:05 AM IST daily via `scheduleDailyCacheRefresh()`
- **Manual refresh**: `POST /api/cache/refresh-all` (requires `usr` + `pwd` in body) clears all Redis + in-memory caches

### Frontend React Query Cache (client)
- **staleTime**: 30 minutes for most queries (data considered fresh)
- **Cart/Notifications**: 30 seconds - 1 minute (more dynamic)
- Backend caching extends effective freshness significantly

### Background Pre-loading
- On successful login (both password and OTP), background pre-load triggers
- Pre-loads: Portfolio, SIP data, Family data
- Non-blocking: Login response returns immediately, caching happens asynchronously
- Reduces perceived load time on dashboard by having data already cached

### Key Insight
NAV data only updates once per day (after market close), enabling aggressive caching without stale data concerns. This significantly reduces external API calls and improves app responsiveness.