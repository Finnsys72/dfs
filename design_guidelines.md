# Financial Advisory App - Design Guidelines

## Brand Identity

**Purpose**: A professional financial advisory mobile app that empowers clients to monitor their investments, track goals, and make informed financial decisions with confidence.

**Aesthetic Direction**: **Refined & Editorial** - Sophisticated, trust-building, and data-focused. Think premium financial publication meets modern fintech. Clean layouts with strong typographic hierarchy, strategic use of whitespace, and professional data visualization. The app should feel authoritative yet approachable.

**Memorable Element**: The portfolio dashboard as a "living document" - elegant charts and metrics that update in real-time, making complex financial data feel accessible and empowering rather than overwhelming.

## Navigation Architecture

**Root Navigation**: Bottom Tab Navigation (6 tabs)
- Dashboard (Home icon)
- Targets (Target/Goal icon)
- Fund Screener (Search/Filter icon)
- Portfolio X-Ray (Pie Chart icon)
- Reports & MIS (Document icon)
- Accounts (User icon)

**Authentication**: Required - SSO with Apple Sign-In (iOS) and Google Sign-In (Android)

## Screen-by-Screen Specifications

### 1. Login Screen
- **Purpose**: Secure client authentication
- **Layout**: 
  - Centered logo and tagline at top third
  - SSO buttons in middle (Apple/Google)
  - Privacy policy and terms links at bottom
- **Components**: Brand logo, SSO buttons, legal links
- **Safe Area**: All insets + Spacing.xl

### 2. Dashboard (Home Tab)
- **Purpose**: Portfolio overview at a glance
- **Layout**:
  - Transparent header with user avatar (right), no title
  - ScrollView with pull-to-refresh
  - Hero card: Total portfolio value (large), today's change (colored)
  - Asset allocation donut chart card
  - Performance line chart card (YTD)
  - Quick stats grid (4 metrics: Holdings, Gains, Returns %, Risk Level)
- **Safe Area**: Top: headerHeight + Spacing.xl, Bottom: tabBarHeight + Spacing.xl
- **Empty State**: "Connect your portfolio to get started" with empty-dashboard.png illustration

### 3. Targets Screen
- **Purpose**: Track financial goals and progress
- **Layout**:
  - Standard header with "Targets" title, "+" button (right)
  - List of goal cards showing: Goal name, target amount, current amount, progress bar, deadline
- **Safe Area**: Top: Spacing.xl, Bottom: tabBarHeight + Spacing.xl
- **Empty State**: "Set your first financial goal" with empty-targets.png illustration

### 4. Fund Screener
- **Purpose**: Search and filter investment funds
- **Layout**:
  - Header with search bar, filter icon (right)
  - List of fund cards: Fund name, category, 1Y return, risk rating, star indicator
- **Components**: Search bar, filter bottom sheet, fund result cards
- **Safe Area**: Top: Spacing.xl, Bottom: tabBarHeight + Spacing.xl
- **Empty State**: "No funds match your criteria" with empty-search.png

### 5. Portfolio X-Ray
- **Purpose**: Detailed asset breakdown and risk analysis
- **Layout**:
  - Transparent header, segmented control (right): "Assets" | "Risk"
  - ScrollView with multiple breakdown cards
  - Asset tab: Allocation by type, sector, geography (pie/bar charts)
  - Risk tab: Risk score gauge, volatility chart, correlation matrix
- **Safe Area**: Top: headerHeight + Spacing.xl, Bottom: tabBarHeight + Spacing.xl

### 6. Reports & MIS
- **Purpose**: Access financial statements and reports
- **Layout**:
  - Standard header with "Reports" title
  - Grouped list: "Recent" section, "All Reports" section
  - Report items: Icon, title, date, file size, download icon
- **Safe Area**: Top: Spacing.xl, Bottom: tabBarHeight + Spacing.xl
- **Empty State**: "No reports available" with empty-reports.png

### 7. Accounts Screen
- **Purpose**: View account details and profile settings
- **Layout**:
  - Transparent header
  - Profile section: Avatar, name, email, account number
  - Grouped settings list: "Account Details", "Preferences", "Security", "Support", "Log Out"
- **Safe Area**: Top: headerHeight + Spacing.xl, Bottom: tabBarHeight + Spacing.xl

## Color Palette

- **Primary**: #0A4D68 (Deep teal - trustworthy, professional)
- **Primary Light**: #127BA3 (for hover/active states)
- **Accent**: #00C896 (Vibrant green - growth, positive)
- **Accent Danger**: #E63946 (Red - losses, warnings)
- **Background**: #F8FAFB (Soft off-white)
- **Surface**: #FFFFFF (Cards, elevated elements)
- **Surface Secondary**: #EDF2F7 (Subtle backgrounds)
- **Text Primary**: #1A202C (Near-black)
- **Text Secondary**: #718096 (Medium gray)
- **Text Tertiary**: #A0AEC0 (Light gray)
- **Border**: #E2E8F0 (Subtle dividers)

## Typography

- **Font**: System (San Francisco for iOS, Roboto for Android) - professional, legible for financial data
- **Type Scale**:
  - Hero: 32px Bold (portfolio value)
  - H1: 24px Bold (screen titles)
  - H2: 20px Semibold (card headers)
  - Body: 16px Regular (descriptions)
  - Caption: 14px Regular (labels, metadata)
  - Small: 12px Regular (fine print)
- **Numbers**: Tabular figures for alignment in tables and charts

## Visual Design

- **Cards**: White background, 12px border radius, subtle shadow (offset: 0,1, opacity: 0.05, radius: 3)
- **Charts**: Use Primary color for single-series data, Accent/Accent Danger for gains/losses
- **Floating Action**: None (use header buttons)
- **Icons**: Feather icons from @expo/vector-icons, 20-24px size
- **Touch Feedback**: Reduce opacity to 0.7 on press

## Assets to Generate

1. **icon.png** - App icon featuring abstract financial graph in teal gradient
2. **splash-icon.png** - Simplified version of app icon for launch screen
3. **empty-dashboard.png** - Minimalist illustration of charts with soft teal accents - WHERE USED: Dashboard empty state
4. **empty-targets.png** - Target/goal icon with progress arc - WHERE USED: Targets screen empty state
5. **empty-search.png** - Magnifying glass with subtle fund symbols - WHERE USED: Fund Screener no results
6. **empty-reports.png** - Document stack illustration - WHERE USED: Reports screen empty state
7. **avatar-placeholder.png** - Neutral user avatar with teal background - WHERE USED: Accounts screen, header