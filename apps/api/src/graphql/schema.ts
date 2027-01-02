import { stylingValues } from '../features/classification/fashionStyling.js'

export const typeDefs = `#graphql
  enum PushPlatform {
    ios
    android
  }

  enum ClothingCategory {
    top
    bottom
    outer
    midlayer
    dress
    shoes
    accessory
    other
  }

  enum ClassificationStatus {
    pending
    classified
    failed
  }

  enum ColorMode {
    solid
    patterned
    multicolor
  }

  enum FashionLayerRole {
    base
    mid
    outer
    single
    unknown
  }

  enum FashionSilhouette {
    slim
    regular
    relaxed
    oversized
    unknown
  }

  enum FashionPattern {
    solid
    stripe
    check
    graphic
    floral
    other
    unknown
  }

  enum FashionMaterial {
    cotton
    denim
    knit
    wool
    leather
    linen
    synthetic
    other
    unknown
  }

  enum FashionTexture {
    smooth
    twill
    corduroy
    ribbed
    cableKnit
    fuzzy
    boucle
    quilted
    suede
    glossy
    distressed
    other
    unknown
  }

  enum FashionWarmth {
    light
    medium
    heavy
    unknown
  }

  enum FashionTrimPresence {
    present
    absent
    unknown
  }

  enum FashionBottomLegShape {
    skinny
    straight
    wide
    tapered
    flared
    unknown
  }

  enum FashionPocketStyle {
    none
    slant
    welt
    patch
    cargo
    kangaroo
    zippered
    mixed
    unknown
  }

  enum FashionNecklineStyle {
    crew
    vNeck
    mock
    turtleneck
    standCollar
    collar
    hood
    scoop
    boat
    square
    other
    unknown
  }

  enum FashionFrontOpeningStyle {
    none
    buttons
    halfButtons
    zipper
    halfZip
    wrap
    other
    unknown
  }

  enum FashionBottomWaistStyle {
    structured
    elastic
    drawstring
    mixed
    unknown
  }

  enum FashionStyle { ${stylingValues.primaryStyle.join(' ')} }
  enum FashionDesignType { ${stylingValues.designType.join(' ')} }
  enum FashionLength { ${stylingValues.length.join(' ')} }
  enum FashionShoulderType { ${stylingValues.shoulderType.join(' ')} }
  enum FashionDesignComplexity { ${stylingValues.designComplexity.join(' ')} }
  enum FashionVisualWeight { ${stylingValues.visualWeight.join(' ')} }
  enum FashionLogoVisibility { ${stylingValues.logoVisibility.join(' ')} }
  enum FashionColorComposition { ${stylingValues.colorComposition.join(' ')} }
  enum FashionDesignDetail { ${stylingValues.designDetails.join(' ')} }

  type FashionItemAttributes {
    layerRole: FashionLayerRole!
    silhouette: FashionSilhouette!
    pattern: FashionPattern!
    material: FashionMaterial!
    texture: FashionTexture
    ribbedCuffs: FashionTrimPresence
    ribbedHem: FashionTrimPresence
    ribbedNeckline: FashionTrimPresence
    necklineStyle: FashionNecklineStyle
    frontOpeningStyle: FashionFrontOpeningStyle
    pocketStyle: FashionPocketStyle
    bottomLegShape: FashionBottomLegShape
    bottomWaistStyle: FashionBottomWaistStyle
    bottomFrontPleats: FashionTrimPresence
    primaryStyle: FashionStyle
    secondaryStyles: [FashionStyle!]
    designType: FashionDesignType
    designDescription: String
    length: FashionLength
    shoulderType: FashionShoulderType
    designComplexity: FashionDesignComplexity
    visualWeight: FashionVisualWeight
    designDetails: [FashionDesignDetail!]
    logoVisibility: FashionLogoVisibility
    colorComposition: FashionColorComposition
    warmth: FashionWarmth!
    formality: Float!
    confidence: Float!
  }

  input FashionItemAttributesInput {
    layerRole: FashionLayerRole!
    silhouette: FashionSilhouette!
    pattern: FashionPattern!
    material: FashionMaterial!
    texture: FashionTexture
    ribbedCuffs: FashionTrimPresence
    ribbedHem: FashionTrimPresence
    ribbedNeckline: FashionTrimPresence
    necklineStyle: FashionNecklineStyle
    frontOpeningStyle: FashionFrontOpeningStyle
    pocketStyle: FashionPocketStyle
    bottomLegShape: FashionBottomLegShape
    bottomWaistStyle: FashionBottomWaistStyle
    bottomFrontPleats: FashionTrimPresence
    primaryStyle: FashionStyle
    secondaryStyles: [FashionStyle!]
    designType: FashionDesignType
    designDescription: String
    length: FashionLength
    shoulderType: FashionShoulderType
    designComplexity: FashionDesignComplexity
    visualWeight: FashionVisualWeight
    designDetails: [FashionDesignDetail!]
    logoVisibility: FashionLogoVisibility
    colorComposition: FashionColorComposition
    warmth: FashionWarmth!
    formality: Float!
    confidence: Float!
  }

  enum PreferredFit {
    wide
    regular
    skinny
  }

  enum Gender {
    male
    female
  }

  enum BodyBuild {
    slim
    average
    athletic
    broad
  }

  enum Season {
    spring
    summer
    autumn
    winter
  }

  enum OutfitStyle {
    minimal
    casual
    street
    classic
    vintage
    sporty
  }

  enum OutfitSource {
    manual
    ai
  }

  enum ImageAssetKind {
    wardrobeOriginal
    wardrobeCutout
    outfitGenerated
  }

  enum ImageUploadStatus {
    pending
    ready
    failed
  }

  enum GenerationStatus {
    queued
    processing
    completed
    failed
  }

  type ApiHealth {
    service: String!
    status: String!
    classifier: String!
  }

  type ViewerStyleProfile {
    gender: Gender
    bodyBuild: BodyBuild
    heightCm: Float
    weightKg: Float
    chestCircumferenceCm: Float
    waistCircumferenceCm: Float
    hipCircumferenceCm: Float
    thighCircumferenceCm: Float
    shoulderWidthCm: Float
    inseamCm: Float
    preferredFit: PreferredFit!
    preferredStyles: [OutfitStyle!]!
  }

  type WearReminderPreferences {
    enabled: Boolean!
    intervalDays: Int!
    combinationReminderEnabled: Boolean!
    itemReminderEnabled: Boolean!
  }

  type Viewer {
    id: ID!
    displayName: String
    email: String
    isTemporary: Boolean!
    styleProfile: ViewerStyleProfile!
    wearReminderPreferences: WearReminderPreferences!
    rediscoveryPushEnabled: Boolean!
    completionPushEnabled: Boolean!
  }

  type AccountInfo {
    displayName: String
    email: String
    loginId: String
  }

  input TestLoginInput {
    loginId: String!
    password: String!
    displayName: String
  }

  type AuthPayload {
    accessToken: String!
    viewer: Viewer!
  }

  input UpdateMyStyleProfileInput {
    gender: Gender!
    bodyBuild: BodyBuild!
    heightCm: Float
    weightKg: Float
    chestCircumferenceCm: Float
    waistCircumferenceCm: Float
    hipCircumferenceCm: Float
    thighCircumferenceCm: Float
    shoulderWidthCm: Float
    inseamCm: Float
    preferredFit: PreferredFit!
    preferredStyles: [OutfitStyle!]!
  }

  input UpdateWearReminderPreferencesInput {
    enabled: Boolean!
    intervalDays: Int!
    combinationReminderEnabled: Boolean!
    itemReminderEnabled: Boolean!
  }

  type ImageAsset {
    id: ID!
    cloudflareImageId: String!
    kind: ImageAssetKind!
    uploadStatus: ImageUploadStatus!
    deliveryVariant: String
    deliveryUrl: String
    originalFilename: String
    storageFilename: String
    mimeType: String
    width: Int
    height: Int
  }

  input PrepareImageUploadInput {
    kind: ImageAssetKind!
    originalFilename: String
    mimeType: String!
  }

  type PreparedImageUpload {
    asset: ImageAsset!
    uploadUrl: String!
    uploadFilename: String!
  }

  enum WearAvoidanceReason { hard_to_style fit_issue temporarily_unused }

  type WardrobeItem {
    id: ID!
    name: String!
    brandName: String
    storageLocation: String
    wearAvoidanceReason: WearAvoidanceReason
    recommendationResumeOn: String
    displayImageAsset: ImageAsset
    originalImageAsset: ImageAsset
    category: ClothingCategory
    additionalCategories: [ClothingCategory!]!
    subcategory: String
    colorName: String
    colorDetailName: String
    colorHex: String
    colorMode: ColorMode
    fashionAttributes: FashionItemAttributes
    seasons: [Season!]!
    tags: [String!]!
    sizeLabel: String
    shoulderWidthCm: Float
    chestWidthCm: Float
    sleeveLengthCm: Float
    totalLengthCm: Float
    waistWidthCm: Float
    hipWidthCm: Float
    inseamCm: Float
    thighWidthCm: Float
    riseCm: Float
    hemWidthCm: Float
    classificationStatus: ClassificationStatus!
    classificationConfidence: Float
    classificationModel: String
    wearCount: Int!
    lastWornAt: String
    archivedAt: String
    createdAt: String!
    updatedAt: String!
  }

  enum WardrobeRediscoveryReason { no_wear_record long_unworn }
  type WardrobeRediscoveryItem {
    item: WardrobeItem!
    reason: WardrobeRediscoveryReason!
    daysSinceLastWorn: Int
    lastWornTemperatureC: Float
  }
  type WardrobeRediscovery {
    day: String!
    items: [WardrobeRediscoveryItem!]!
  }

  input CreateWardrobeItemInput {
    registrationRequestId: String
    name: String!
    brandName: String
    storageLocation: String
    displayImageAssetId: ID!
    originalImageAssetId: ID
    category: ClothingCategory
    additionalCategories: [ClothingCategory!]
    subcategory: String
    colorName: String
    colorDetailName: String
    colorHex: String
    colorMode: ColorMode
    fashionAttributes: FashionItemAttributesInput
    seasons: [Season!]!
    tags: [String!]
    sizeLabel: String
    shoulderWidthCm: Float
    chestWidthCm: Float
    sleeveLengthCm: Float
    totalLengthCm: Float
    waistWidthCm: Float
    hipWidthCm: Float
    inseamCm: Float
    thighWidthCm: Float
    riseCm: Float
    hemWidthCm: Float
    classificationStatus: ClassificationStatus
    classificationConfidence: Float
    classificationModel: String
  }

  input UpdateWardrobeItemInput {
    name: String
    brandName: String
    storageLocation: String
    wearAvoidanceReason: WearAvoidanceReason
    recommendationResumeOn: String
    category: ClothingCategory
    additionalCategories: [ClothingCategory!]
    subcategory: String
    colorName: String
    colorDetailName: String
    colorHex: String
    colorMode: ColorMode
    fashionAttributes: FashionItemAttributesInput
    seasons: [Season!]
    tags: [String!]
    sizeLabel: String
    shoulderWidthCm: Float
    chestWidthCm: Float
    sleeveLengthCm: Float
    totalLengthCm: Float
    waistWidthCm: Float
    hipWidthCm: Float
    inseamCm: Float
    thighWidthCm: Float
    riseCm: Float
    hemWidthCm: Float
  }

  type OutfitItem {
    id: ID!
    wardrobeItemId: ID!
    slot: ClothingCategory!
    layerOrder: Int!
    isBaseLayer: Boolean
    wardrobeItem: WardrobeItem!
  }

  type OutfitGeneration {
    id: ID!
    status: GenerationStatus!
    model: String
    prompt: String
    errorMessage: String
    requestedAt: String!
    completedAt: String
    imageAsset: ImageAsset
  }

  type OutfitRecommendationColor {
    name: String!
    hex: String!
    reason: String!
    role: String!
  }

  type OutfitRecommendationCandidate {
    item: WardrobeItem!
    reason: String!
    relation: String!
  }

  type OutfitRecommendation {
    targetCategory: ClothingCategory!
    headline: String!
    summary: String!
    recommendedColors: [OutfitRecommendationColor!]!
    candidates: [OutfitRecommendationCandidate!]!
    model: String!
    source: String!
  }

  enum OutfitRecommendationMode {
    items
    colors
  }

  enum ThermalRecommendationDirection { warmer cooler neutral }
  type ThermalRecommendationContext {
    revision: String!
    direction: ThermalRecommendationDirection!
    strength: Float!
    sampleCount: Int!
  }

  type OutfitSelectionCriterion {
    label: String!
    value: String!
    itemIds: [ID!]!
  }

  type OutfitReplacement {
    selectionCriteria: [OutfitSelectionCriterion!]
    itemId: ID!
    headline: String!
    summary: String!
    reasons: [String!]!
    brightness: String
    warmer: Boolean!
    colorSchemeApplied: Boolean!
  }

  type OutfitChangeSuggestion {
    label: String!
    targetItemId: ID!
    replacement: OutfitReplacement!
  }

  type TodayOutfitRecommendation {
    stylingPoint: String
    selectionCriteria: [OutfitSelectionCriterion!]
    conversationScope: String
    alternatives: [TodayOutfitRecommendation!]
    combinationCount: Int!
    previousDayRepeatOnly: Boolean
    seenOutfitsOnly: Boolean
    date: String!
    season: Season!
    ready: Boolean!
    headline: String!
    summary: String!
    style: String
    items: [WardrobeItem!]!
    reasons: [String!]!
    profileSummary: [String!]!
    model: String!
    source: String!
    colorSchemeApplied: Boolean!
    weather: WeatherSnapshot
    thermalContext: ThermalRecommendationContext
  }

  enum AiCreditKind {
    preview
    recommendation
  }

  type AiCreditHistoryEntry {
    id: ID!
    kind: String!
    delta: Int!
    balance: Int!
    createdAt: String!
  }

  type PreviewCredits {
    testRefillAvailable: Boolean!
    freeRemaining: Int!
    rewardRemaining: Int!
    totalRemaining: Int!
    adRewardsRemaining: Int
    rewardMode: String!
    resetsAt: String!
    pendingRewardSessionId: ID
    capacity: Int
    nextRefillAt: String
    serverNow: String
  }

  type PreviewRewardSession {
    id: ID!
    mode: String!
    adUnitId: String!
    status: String!
    watchedAt: String
    validUntil: String!
  }

  type OutfitPreviewJob {
    id: ID!
    status: String!
    selectedItemIds: [ID!]!
    style: String
    imageAssetId: ID
    model: String
    errorCode: String
    errorMessage: String
    createdAt: String!
    path: String!
  }

  input StartOutfitPreviewInput {
    selectedItemIds: [ID!]!
    style: String
    sourceOutfitId: ID
    requestId: String!
  }

  type OutfitPreview {
    imageBase64: String!
    mimeType: String!
    model: String!
    assetId: ID!
    imageUrl: String!
  }

  type StoredOutfitPreview {
    assetId: ID!
    imageUrl: String!
    mimeType: String!
    model: String!
  }

  type CompletedOutfitPreview {
    assetId: ID!
    imageUrl: String!
    mimeType: String!
    model: String!
    jobId: ID
    createdAt: String!
  }

  type Outfit {
    id: ID!
    name: String!
    style: String!
    seasons: [Season!]!
    source: OutfitSource!
    plannerOnly: Boolean!
    note: String
    items: [OutfitItem!]!
    generations: [OutfitGeneration!]!
    createdAt: String!
    updatedAt: String!
  }

  input CreateOutfitItemInput {
    wardrobeItemId: ID!
    layerOrder: Int!
    isBaseLayer: Boolean
    slot: ClothingCategory
  }

  input OutfitPreviewImageInput {
    assetId: ID
    imageBase64: String
    mimeType: String!
    model: String!
  }

  input CreateOutfitInput {
    name: String!
    style: String!
    seasons: [Season!]!
    source: OutfitSource
    note: String
    items: [CreateOutfitItemInput!]!
    previewImage: OutfitPreviewImageInput
    previewImageAssetId: ID
  }

  input UpdateOutfitInput {
    name: String!
    style: String!
    seasons: [Season!]!
    items: [CreateOutfitItemInput!]!
    previewImage: OutfitPreviewImageInput
  }

  input OutfitRecommendationInput {
    selectedItemIds: [ID!]!
    targetCategory: ClothingCategory!
    mode: OutfitRecommendationMode
  }

  input TodayOutfitRecommendationInput {
    conversation: [String!]
    previousItemIds: [ID!]
    continueConversation: Boolean
    requiredItemIds: [ID!]
    preferredColorItemIds: [ID!]
    candidateItemIds: [ID!]
    comfortPreferred: Boolean
    mood: String
    excludedItemIds: [ID!]
    occasion: String
    brightness: String
    strictColorScheme: Boolean
    includeAlternatives: Boolean
    date: String!
    season: Season!
    colorScheme: String
    baseItemId: ID
    style: OutfitStyle
    variation: Int
    excludedOuterItemIds: [ID!]
    previousDayOutfitItemIds: [[ID!]!]
    seenOutfitItemIds: [[ID!]!]
    recentShoeItemIds: [ID!]
    weather: WeatherSnapshotInput
    thermalContextRevision: String
  }

  input WeatherForecastInput {
    latitude: Float!
    longitude: Float!
    date: String!
  }

  input WeatherSnapshotInput {
    date: String!
    expiresAt: String
    temperatureC: Float!
    meanTemperatureC: Float
    minTemperatureC: Float!
    maxTemperatureC: Float!
    apparentTemperatureC: Float!
    precipitationProbability: Float
    weatherCode: Int!
    summary: String!
    recommendedSeason: Season!
    source: String!
    attribution: String!
    attributionUrl: String!
  }

  type WeatherSnapshot {
    date: String!
    expiresAt: String
    temperatureC: Float!
    meanTemperatureC: Float
    minTemperatureC: Float!
    maxTemperatureC: Float!
    apparentTemperatureC: Float!
    precipitationProbability: Float
    weatherCode: Int!
    summary: String!
    recommendedSeason: Season!
    source: String!
    attribution: String!
    attributionUrl: String!
  }

  input OutfitPreviewInput {
    selectedItemIds: [ID!]!
    style: String
  }

  enum WearFeeling { cold comfortable hot }

  type PlannerEntry {
    id: ID!
    date: String!
    title: String
    occasion: String
    weatherSummary: String
    temperatureC: Float
    wornAt: String
    wearFeeling: WearFeeling
    wearTemperatureC: Float
    wearForecastTemperatureC: Float
    manualWearTemperatureC: Float
    outfit: Outfit
    createdAt: String!
    updatedAt: String!
  }

  type PlannerWeek {
    id: ID!
    weekStartsOn: String!
    entries: [PlannerEntry!]!
  }

  type OutfitWearRecord {
    outfitId: ID!
    date: String!
    temperatureC: Float
    wornAt: String
  }

  type TemperatureWearRecord {
    date: String!
    temperatureC: Float
    feeling: WearFeeling
    outfitId: ID!
    wornAt: String!
    automaticTemperatureC: Float
    forecastTemperatureC: Float
    manualTemperatureC: Float
  }

  type TemperatureWearGroup {
    id: ID!
    outfit: Outfit!
    matchingDate: String!
    records: [TemperatureWearRecord!]!
  }

  input TemperatureWearHistoryInput {
    minTemperatureC: Float
    maxTemperatureC: Float
    feeling: WearFeeling
    unrecordedOnly: Boolean
    compositionItemIds: [ID!]
    outfitFilter: OutfitPageInput
    limit: Int
    cursor: String
  }

  type TemperatureWearHistoryPage {
    items: [TemperatureWearGroup!]!
    totalCount: Int!
    hasNextPage: Boolean!
    nextCursor: String
  }

  input WearWeatherLocationInput {
    latitude: Float!
    longitude: Float!
  }

  enum RecentWearConflictKind {
    exact
    combination
    item
  }

  type RecentWearConflict {
    kind: RecentWearConflictKind!
    wornDate: String!
    itemIds: [ID!]!
    outfitName: String
  }

  input RecentWearConflictInput {
    itemIds: [ID!]!
    targetDate: String!
    intervalDays: Int!
    combinationReminderEnabled: Boolean!
    itemReminderEnabled: Boolean!
    includeTargetDate: Boolean = false
  }

  input SetPlannerEntryInput {
    weekStartsOn: String!
    date: String!
    outfitId: ID!
    activeItemsOnly: Boolean
    confirmWorn: Boolean
    title: String
    occasion: String
    weatherSummary: String
    temperatureC: Float
  }

  input SetPlannerEntryWornInput {
    weekStartsOn: String!
    date: String!
    outfitId: ID!
    worn: Boolean!
  }

  input SetPlannerEntryWearFeelingInput {
    weekStartsOn: String!
    date: String!
    outfitId: ID!
    wornAt: String!
    feeling: WearFeeling
    manualTemperatureC: Float
  }

  input SetDirectPlannerEntryInput {
    weekStartsOn: String!
    date: String!
    itemIds: [ID!]!
    items: [CreateOutfitItemInput!]
    seasons: [Season!]
    confirmWorn: Boolean
    name: String
    style: String
    previewImage: OutfitPreviewImageInput
    recommendationName: String
    recommendationStyle: String
    weatherSummary: String
    temperatureC: Float
  }

  input MovePlannerEntryInput {
    weekStartsOn: String!
    sourceDate: String!
    targetDate: String!
  }

  input ClassifyWardrobeImageInput {
    imageBase64: String!
    mimeType: String!
    filename: String
    includeCutout: Boolean = true
  }

  input AnalyzeGarmentSizeChartInput {
    imageBase64: String!
    mimeType: String!
    filename: String
    category: ClothingCategory!
  }

  type ClassificationCandidate {
    category: ClothingCategory!
    subcategory: String!
    label: String!
    score: Float!
  }

  type ClothingClassification {
    category: ClothingCategory!
    categoryLabel: String!
    subcategory: String!
    subcategoryLabel: String!
    suggestedName: String!
    colorName: String!
    colorDetailName: String!
    colorHex: String!
    colorRgb: [Int!]!
    colorMode: ColorMode!
    fashionAttributes: FashionItemAttributes
    confidence: Float!
    model: String!
    candidates: [ClassificationCandidate!]!
    cutoutImageBase64: String
    cutoutMimeType: String
  }

  type WardrobeImageCutout {
    imageBase64: String!
    mimeType: String!
  }

  type GarmentSizeChartRow {
    sizeLabel: String!
    shoulderWidthCm: Float
    chestWidthCm: Float
    sleeveLengthCm: Float
    totalLengthCm: Float
    waistWidthCm: Float
    hipWidthCm: Float
    inseamCm: Float
    thighWidthCm: Float
    riseCm: Float
    hemWidthCm: Float
  }

  type GarmentSizeChartAnalysis {
    rows: [GarmentSizeChartRow!]!
    notes: [String!]!
    model: String!
  }

  enum CatalogSort { latest oldest }
  input WardrobePageInput {
    limit: Int = 20
    cursor: String
    sort: CatalogSort = latest
    category: ClothingCategory
    subcategory: String
    brandName: String
    unbrandedOnly: Boolean
    brandNames: [String!]
    includeUnbranded: Boolean
    season: Season
    color: String
    colors: [String!]
    tag: String
    tags: [String!]
    search: String
  }
  input OutfitPageInput {
    limit: Int = 20
    cursor: String
    sort: CatalogSort = latest
    style: String
    season: Season
    color: String
    wardrobeItemIds: [ID!]
    search: String
  }
  type WardrobePage { items: [WardrobeItem!]! totalCount: Int! hasNextPage: Boolean! nextCursor: String }
  type OutfitPage { items: [Outfit!]! totalCount: Int! hasNextPage: Boolean! nextCursor: String }
  type CatalogColor { name: String! hex: String! }
  type WardrobeFilterOptions {
    totalCount: Int!
    categories: [ClothingCategory!]!
    subcategories: [String!]!
    colors: [CatalogColor!]!
    tags: [String!]!
  }
  type OutfitFilterOptions { totalCount: Int! styles: [String!]! colors: [CatalogColor!]! }
  type StatisticsBucket { key: String! label: String! count: Int! color: String }
  type MostWornItem { id: ID! name: String! wearCount: Int! imageUrl: String }
  type MostWornOutfit { id: ID! name: String! wearCount: Int! imageUrl: String itemImageUrls: [String!]! }
  type WardrobeStatistics {
    totalItems: Int!
    totalOutfits: Int!
    wearRecordCount: Int!
    unwornCount: Int!
    unwornOutfitCount: Int!
    throughDate: String!
    categories: [StatisticsBucket!]!
    colors: [StatisticsBucket!]!
    wornStyles: [StatisticsBucket!]!
    mostWorn: [MostWornItem!]!
    mostWornOutfits: [MostWornOutfit!]!
  }

  type Query {
    aiCreditHistory: [AiCreditHistoryEntry!]!
    previewCredits(kind: AiCreditKind = preview): PreviewCredits!
    previewRewardSession(id: ID!): PreviewRewardSession!
    wardrobePage(input: WardrobePageInput): WardrobePage!
    outfitPage(input: OutfitPageInput): OutfitPage!
    wardrobeFilterOptions(category: ClothingCategory, subcategory: String): WardrobeFilterOptions!
    outfitFilterOptions: OutfitFilterOptions!
    wardrobeStatistics: WardrobeStatistics!
    wardrobeRediscovery: WardrobeRediscovery!
    health: ApiHealth!
    me: Viewer!
    myAccount: AccountInfo!
    wardrobeItems(category: ClothingCategory, subcategory: String): [WardrobeItem!]!
    wardrobeBrandOptions: [String!]!
    wardrobeItem(id: ID!): WardrobeItem!
    outfits(style: String, wardrobeItemIds: [ID!]): [Outfit!]!
    outfit(id: ID!): Outfit!
    outfitPreviewJobs: [OutfitPreviewJob!]!
    outfitPreviewJob(id: ID!): OutfitPreviewJob!
    outfitPreviewAsset(id: ID!): StoredOutfitPreview!
    outfitPreviewForItems(selectedItemIds: [ID!]!, style: String): CompletedOutfitPreview
    outfitRecommendation(input: OutfitRecommendationInput!): OutfitRecommendation!
    todayOutfitRecommendation(input: TodayOutfitRecommendationInput!): TodayOutfitRecommendation!
    outfitReplacements(input: TodayOutfitRecommendationInput!, itemIds: [ID!]!, targetItemId: ID!): [OutfitReplacement!]!
    outfitChangeSuggestions(input: TodayOutfitRecommendationInput!, itemIds: [ID!]!): [OutfitChangeSuggestion!]!
    thermalRecommendationContext(date: String!, meanTemperatureC: Float!): ThermalRecommendationContext!
    plannerWeek(weekStartsOn: String!): PlannerWeek
    plannerEntries(from: String!, to: String!): [PlannerEntry!]!
    outfitWearHistory(outfitIds: [ID!]!): [OutfitWearRecord!]!
    temperatureWearHistory(input: TemperatureWearHistoryInput): TemperatureWearHistoryPage!
    recentWearConflict(input: RecentWearConflictInput!): RecentWearConflict
    weatherForecast(input: WeatherForecastInput!): WeatherSnapshot!
  }

  type Mutation {
    startPreviewReward(kind: AiCreditKind = preview): PreviewRewardSession!
    markPreviewRewardWatched(id: ID!): PreviewRewardSession!
    completeTestPreviewReward(id: ID!): PreviewRewardSession!
    refillTestAiCredits: PreviewCredits!
    testLogin(input: TestLoginInput!): AuthPayload!
    logout: Boolean!
    deleteMyAccount(confirmation: String!): Boolean!
    registerMyPushToken(token: String!, platform: PushPlatform!): Boolean!
    sendTestPushNotification: Boolean!
    updateMyStyleProfile(input: UpdateMyStyleProfileInput!): Viewer!
    updateWearReminderPreferences(input: UpdateWearReminderPreferencesInput!): Viewer!
    setWardrobeRediscoveryPushEnabled(enabled: Boolean!): Viewer!
    setCompletionPushEnabled(enabled: Boolean!): Viewer!
    prepareImageUpload(input: PrepareImageUploadInput!): PreparedImageUpload!
    confirmImageUpload(assetId: ID!): ImageAsset!
    createWardrobeItem(input: CreateWardrobeItemInput!): WardrobeItem!
    updateWardrobeItem(id: ID!, input: UpdateWardrobeItemInput!): WardrobeItem!
    archiveWardrobeItem(id: ID!): WardrobeItem!
    markWardrobeRediscoverySeen(day: String!, itemIds: [ID!]!): Boolean!
    deleteWardrobeBrand(brandName: String!): Int!
    createOutfit(input: CreateOutfitInput!): Outfit!
    updateOutfit(id: ID!, input: UpdateOutfitInput!): Outfit!
    startOutfitPreview(input: StartOutfitPreviewInput!): OutfitPreviewJob!
    acknowledgeOutfitPreviewJob(id: ID!): Boolean!
    generateOutfitPreview(input: OutfitPreviewInput!): OutfitPreview!
    deleteOutfit(id: ID!): Boolean!
    setPlannerEntry(input: SetPlannerEntryInput!): PlannerWeek!
    setPlannerEntryWorn(input: SetPlannerEntryWornInput!): PlannerWeek!
    setPlannerEntryWearFeeling(input: SetPlannerEntryWearFeelingInput!): PlannerWeek!
    syncWearWeatherLocation(input: WearWeatherLocationInput): Boolean!
    setDirectPlannerEntry(input: SetDirectPlannerEntryInput!): PlannerWeek!
    movePlannerEntry(input: MovePlannerEntryInput!): PlannerWeek!
    savePlannerOutfitToLookbook(outfitId: ID!, previewImage: OutfitPreviewImageInput): Outfit!
    clearPlannerEntry(weekStartsOn: String!, date: String!): PlannerWeek
    classifyWardrobeImage(input: ClassifyWardrobeImageInput!): ClothingClassification!
    removeWardrobeImageBackground(input: ClassifyWardrobeImageInput!): WardrobeImageCutout!
    analyzeGarmentSizeChart(input: AnalyzeGarmentSizeChartInput!): GarmentSizeChartAnalysis!
  }
`
