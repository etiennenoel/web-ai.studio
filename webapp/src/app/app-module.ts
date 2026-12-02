import {ChatPage} from './pages/chat/chat.page';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import { TitleStrategy } from '@angular/router';
import { WebAiTitleStrategy } from './core/strategies/web-ai-title.strategy';
import {DialogModule} from '@angular/cdk/dialog';
import {DragDropModule} from '@angular/cdk/drag-drop';
import { LayoutComponent } from './components/layout/layout.component';
import { HeaderComponent } from './components/header/header.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { TranslationPage } from './pages/translation/translation.page';
import { WritingAssistancePage } from './pages/writing-assistance/writing-assistance.page';

import {
  NgModule,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
  provideZonelessChangeDetection, isDevMode
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { BrowserModule, provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { AppRoutingModule } from './app-routing-module';
import { PromptCodeModal } from './components/prompt-code-modal/prompt-code-modal';
import { TranslationCodeModal } from './components/translation-code-modal/translation-code-modal';
import { WritingAssistanceCodeModal } from './components/writing-assistance-code-modal/writing-assistance-code-modal';
import {AutoScrollDirective} from './directives/auto-scroll.directive';
import { CortexPage } from './pages/cortex/cortex.page';
import { CortexInsightsPage } from './pages/cortex-insights/cortex-insights.page';
import { DecisionsBenchmarkPage } from './pages/decisions-benchmark/decisions-benchmark.page';
import { CortexFilterDropdownComponent } from './pages/cortex/components/filter-dropdown/filter-dropdown.component';
import { CortexShareModalComponent } from './pages/cortex/components/share-modal/share-modal.component';
import { CortexExtensionModalComponent } from './pages/cortex/components/extension-modal/extension-modal.component';
import {AxonTestSuiteExecutor} from './pages/cortex/axon/axon-test-suite.executor';
import {
  LanguageDetectorShortStringColdStartAxonTest
} from './pages/cortex/axon/tests/language-detector/language-detector-short-string-cold-start.axon-test';
import { AxonTestStatusBadgeComponent } from './pages/cortex/axon/components/axon-test-status-badge/axon-test-status-badge.component';
import {
  LanguageDetectorShortStringWarmStartAxonTest
} from './pages/cortex/axon/tests/language-detector/language-detector-short-string-warm-start.axon-test';
import {
  TranslatorShortStringEnglishToFrenchColdStartAxonTest
} from './pages/cortex/axon/tests/translator/translator-short-string-english-to-french-cold-start.axon-test';
import {
  TranslatorShortStringEnglishToFrenchWarmStartAxonTest
} from './pages/cortex/axon/tests/translator/translator-short-string-english-to-french-warm-start.axon-test';
import {
  SummarizerLongNewsArticleColdStartAxonTest
} from './pages/cortex/axon/tests/summarizer/summarizer-long-news-article-cold-start.axon-test';
import {
  SummarizerLongNewsArticleWarmStartAxonTest
} from './pages/cortex/axon/tests/summarizer/summarizer-long-news-article-warm-start.axon-test';
import {
  SummarizerLongNewsArticleSpeedColdStartAxonTest
} from './pages/cortex/axon/tests/summarizer/summarizer-long-news-article-speed-cold-start.axon-test';
import {
  SummarizerLongNewsArticleSpeedWarmStartAxonTest
} from './pages/cortex/axon/tests/summarizer/summarizer-long-news-article-speed-warm-start.axon-test';
import {
  SummarizerMaxContextColdStartAxonTest
} from './pages/cortex/axon/tests/summarizer/summarizer-max-context-cold-start.axon-test';
import {
  SummarizerMaxContextWarmStartAxonTest
} from './pages/cortex/axon/tests/summarizer/summarizer-max-context-warm-start.axon-test';
import {
  PromptTextFactAnalysisColdStartAxonTest
} from './pages/cortex/axon/tests/prompt-text/prompt-text-fact-analysis-cold-start.axon-test';
import {
  PromptTextEthicalAndCreativeColdStartAxonTest
} from './pages/cortex/axon/tests/prompt-text/prompt-text-ethical-and-creative-cold-start.axon-test';
import {
  PromptTextTechnicalChallengeStartAxonTest
} from './pages/cortex/axon/tests/prompt-text/prompt-text-technical-challenge-start.axon-test';
import {
  PromptTextLongDocumentSummarizationColdStartAxonTest
} from './pages/cortex/axon/tests/prompt-text/prompt-text-long-document-summarization-cold-start.axon-test';
import {
  PromptTextLongDocumentSummarizationWarmStartAxonTest
} from './pages/cortex/axon/tests/prompt-text/prompt-text-long-document-summarization-warm-start.axon-test';
import { PromptImageOcrHandwrittenLetter1ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-handwritten-letter-1-cold-start.axon-test';
import { PromptImageOcrHandwrittenLetter2ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-handwritten-letter-2-cold-start.axon-test';
import { PromptImageOcrHandwrittenLetter3ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-handwritten-letter-3-cold-start.axon-test';
import { PromptImageOcrHandwrittenName1ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-handwritten-name-1-cold-start.axon-test';
import { PromptImageOcrHandwrittenName2ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-handwritten-name-2-cold-start.axon-test';
import { PromptImageOcrHandwrittenName3ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-handwritten-name-3-cold-start.axon-test';
import { PromptImageOcrComputerFontColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-ocr-computer-font-cold-start.axon-test';
import { PromptImageDescribeColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-describe-cold-start.axon-test';
import { PromptImageExplainMemeColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-explain-meme-cold-start.axon-test';
import { PromptImageExplainEmotionColdStartAxonTest } from './pages/cortex/axon/tests/prompt-image/prompt-image-explain-emotion-cold-start.axon-test';
import { PromptAudioTranscription119ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-audio/prompt-audio-transcription-119-cold-start.axon-test';
import { PromptAudioTranscription4167ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-audio/prompt-audio-transcription-4167-cold-start.axon-test';
import { PromptAudioTranscription46ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-audio/prompt-audio-transcription-46-cold-start.axon-test';
import { PromptAudioTranscription5670ColdStartAxonTest } from './pages/cortex/axon/tests/prompt-audio/prompt-audio-transcription-5670-cold-start.axon-test';
import { CodeModal } from './modals/code/code.modal';
import {AppComponent} from './app.component';
import {MarkdownPipe} from './shared/pipes/markdown.pipe';
import {ChatComponent} from './components/chat/chat.component';
import {MarkdownRendererComponent} from './components/markdown-renderer/markdown-renderer.component';
import {PromptInputComponent} from './components/prompt-input/prompt-input.component';
import {CodeEditorComponent} from './shared/components/code-editor/code-editor.component';
import {WritingAssistanceInputComponent} from './components/writing-assistance-input/writing-assistance-input.component';
import {AttachmentModalComponent} from './components/prompt-input/attachment-modal/attachment-modal.component';
import {LatencyLoaderComponent} from './components/latency-loader/latency-loader.component';
import { ServiceWorkerModule } from '@angular/service-worker';
import { PrivacyPolicyPage } from './pages/privacy-policy/privacy-policy.page';
import { TermsOfServicePage } from './pages/terms-of-service/terms-of-service.page';
import { BugsPage } from './pages/bugs/bugs.page';
import { FirstCreateShouldFullyLoadTheModelPage } from './pages/bugs/first-create-should-fully-load-the-model/first-create-should-fully-load-the-model.page';
import { LargeContextSummarizationLatencyPage } from './pages/bugs/large-context-summarization-latency/large-context-summarization-latency.page';
import { ColdStartAvailabilityPage } from './pages/bugs/cold-start-availability/cold-start-availability.page';
import {EvalsPage} from './pages/evals/evals.page';
import {ExtensionLandingPage} from './pages/extension-landing/extension-landing.page';
import {HistoryListComponent} from './components/history-list/history-list.component';

import {CameraModalComponent} from './components/prompt-input/camera-modal/camera-modal.component';
import {AudioRecordingModalComponent} from './components/prompt-input/audio-recording-modal/audio-recording-modal.component';
import {DemosPage} from './pages/demos/demos.page';
import {DemoLayoutComponent} from './pages/demos/components/demo-layout/demo-layout.component';
import {DemoPreviewComponent} from './pages/demos/components/demo-preview/demo-preview.component';
import { TranslationDemoComponent } from './pages/demos/features/translation-demo.component';
import { SummarizationDemoComponent } from './pages/demos/features/summarization-demo.component';
import { ProofreadingDemoComponent } from './pages/demos/features/proofreading-demo.component';
import { ToneChangerDemoComponent } from './pages/demos/features/tone-changer-demo.component';
import { BrainstormingDemoComponent } from './pages/demos/features/brainstorming-demo.component';
import { WriteJavascriptDemoComponent } from './pages/demos/features/write-javascript-demo.component';
import { WriteHtmlCssDemoComponent } from './pages/demos/features/write-html-css-demo.component';
import { Eli5DemoComponent } from './pages/demos/features/eli5-demo.component';
import { SqlGeneratorDemoComponent } from './pages/demos/features/sql-generator-demo.component';
import { WriteEmailDemoComponent } from './pages/demos/features/write-email-demo.component';
import { OcrDemoComponent } from './pages/demos/features/ocr-demo.component';
import { ImageDescriptionDemoComponent } from './pages/demos/features/image-description-demo.component';
import { ExplainMemeDemoComponent } from './pages/demos/features/explain-meme-demo.component';
import { FridgeRecipeDemoComponent } from './pages/demos/features/fridge-recipe-demo.component';
import { ImageCategorizationDemoComponent } from './pages/demos/features/image-categorization-demo.component';
import { AudioTranscriptionDemoComponent } from './pages/demos/features/audio-transcription-demo.component';
import { MeetingNotesDemoComponent } from './pages/demos/features/meeting-notes-demo.component';
import { AudioSummarizationDemoComponent } from './pages/demos/features/audio-summarization-demo.component';
import { StructuredJsonDemoComponent } from './pages/demos/features/structured-json-demo.component';
import { ExtractEntitiesDemoComponent } from './pages/demos/features/extract-entities-demo.component';
import { ImageAudioQueryDemoComponent } from './pages/demos/features/image-audio-query-demo.component';
import { ReceiptToJsonDemoComponent } from './pages/demos/features/receipt-to-json-demo.component';
import { EmbedderStatusComponent } from './pages/demos/components/embedder-status/embedder-status.component';
import { DocumentChatDemoComponent } from './pages/demos/features/document-chat-demo.component';
import { SemanticSearchDemoComponent } from './pages/demos/features/semantic-search-demo.component';
import { SmartTriageDemoComponent } from './pages/demos/features/smart-triage-demo.component';
import { DuplicateDetectorDemoComponent } from './pages/demos/features/duplicate-detector-demo.component';
import { ClusterLabelDemoComponent } from './pages/demos/features/cluster-label-demo.component';
import { SemanticCacheDemoComponent } from './pages/demos/features/semantic-cache-demo.component';
import { CommandPaletteDemoComponent } from './pages/demos/features/command-palette-demo.component';
import { SemanticWordGameDemoComponent } from './pages/demos/features/semantic-word-game-demo.component';
import { ApiStatusComponent } from './pages/demos/components/api-status/api-status.component';
import { LiveTranslatedCaptionsDemoComponent } from './pages/demos/features/live-translated-captions-demo.component';
import { SpeakToFillDemoComponent } from './pages/demos/features/speak-to-fill-demo.component';
import { AsrQualityTiersDemoComponent } from './pages/demos/features/asr-quality-tiers-demo.component';
import { ContextualBiasingDemoComponent } from './pages/demos/features/contextual-biasing-demo.component';
import { PolyglotChatDemoComponent } from './pages/demos/features/polyglot-chat-demo.component';
import { ProofreaderInlineDemoComponent } from './pages/demos/features/proofreader-inline-demo.component';
import { UniversalInboxDemoComponent } from './pages/demos/features/universal-inbox-demo.component';
import { TonePadDemoComponent } from './pages/demos/features/tone-pad-demo.component';
import { SummarizerMatrixDemoComponent } from './pages/demos/features/summarizer-matrix-demo.component';
import { ReplyComposerDemoComponent } from './pages/demos/features/reply-composer-demo.component';
import { DictateAndPolishDemoComponent } from './pages/demos/features/dictate-and-polish-demo.component';
import { CameraQaDemoComponent } from './pages/demos/features/camera-qa-demo.component';
import { DrawAndGuessDemoComponent } from './pages/demos/features/draw-and-guess-demo.component';
import { StoryTimeDemoComponent } from './pages/demos/features/story-time-demo.component';
import { ToolCallingDemoComponent } from './pages/demos/features/tool-calling-demo.component';
import { ScreenshotToCodeDemoComponent } from './pages/demos/features/screenshot-to-code-demo.component';
import { RegexLabDemoComponent } from './pages/demos/features/regex-lab-demo.component';
import { CsvQaDemoComponent } from './pages/demos/features/csv-qa-demo.component';
import { SessionBranchingDemoComponent } from './pages/demos/features/session-branching-demo.component';
import { LocalizationQaDemoComponent } from './pages/demos/features/localization-qa-demo.component';
import { OmniboxDemoComponent } from './pages/demos/features/omnibox-demo.component';
import { ModerationCascadeDemoComponent } from './pages/demos/features/moderation-cascade-demo.component';
import { StudyKitDemoComponent } from './pages/demos/features/study-kit-demo.component';
import { PhotoSearchDemoComponent } from './pages/demos/features/photo-search-demo.component';
import { TongueTwisterDemoComponent } from './pages/demos/features/tongue-twister-demo.component';
import { MysteryLanguageDemoComponent } from './pages/demos/features/mystery-language-demo.component';
import { GetStartedPage } from './pages/docs/get-started/get-started.page';
import { CheckAvailabilityPage } from './pages/docs/check-availability/check-availability.page';
import { TrackingDownloadPage } from './pages/docs/tracking-download/tracking-download.page';
import { AbortingOperationsPage } from './pages/docs/aborting-operations/aborting-operations.page';
import { DocsErrorsPage } from './pages/docs/errors/errors.page';
import { DocsHomePage } from './pages/docs/docs-home.page';
import { PromptApiPage } from './pages/docs/apis/prompt-api.page';
import { SummarizerApiPage } from './pages/docs/apis/summarizer-api.page';
import { WriterApiPage } from './pages/docs/apis/writer-api.page';
import { RewriterApiPage } from './pages/docs/apis/rewriter-api.page';
import { TranslatorApiPage } from './pages/docs/apis/translator-api.page';
import { LanguageDetectorApiPage } from './pages/docs/apis/language-detector-api.page';
import { ProofreaderApiPage } from './pages/docs/apis/proofreader-api.page';
import { SemanticEmbedderApiPage } from './pages/docs/apis/semantic-embedder-api.page';
import { ClassifierApiPage } from './pages/docs/apis/classifier-api.page';
import { CodeSnippetComponent } from './components/code-snippet/code-snippet.component';
import { DocsSectionHeaderComponent } from './components/docs-section-header/docs-section-header.component';
import { PracticeComparisonComponent } from './components/practice-comparison/practice-comparison.component';
import { PracticeMockComponent } from './components/practice-mock/practice-mock.component';
import { BestPracticesPage } from './pages/best-practices/best-practices.page';
import { SessionManagementPage } from './pages/best-practices/session-management/session-management.page';
import { PerformancePage } from './pages/best-practices/performance/performance.page';
import { StreamingPage } from './pages/best-practices/streaming/streaming.page';
import { StructuredOutputPage } from './pages/best-practices/structured-output/structured-output.page';
import { UserExperiencePage } from './pages/best-practices/user-experience/user-experience.page';


import { SafeHtmlPipe } from './shared/pipes/safe-html.pipe';
import { PromptPlaygroundPage } from './pages/playgrounds/prompt/prompt.page';
import { SummarizerPlaygroundPage } from './pages/playgrounds/summarizer/summarizer.page';
import { WriterPlaygroundPage } from './pages/playgrounds/writer/writer.page';
import { RewriterPlaygroundPage } from './pages/playgrounds/rewriter/rewriter.page';
import { TranslatorPlaygroundPage } from './pages/playgrounds/translator/translator.page';
import { LanguageDetectorPlaygroundPage } from './pages/playgrounds/language-detector/language-detector.page';
import { ProofreaderPlaygroundPage } from './pages/playgrounds/proofreader/proofreader.page';
import { SemanticEmbedderPlaygroundPage } from './pages/playgrounds/semantic-embedder/semantic-embedder.page';
import { ClassifierPlaygroundPage } from './pages/playgrounds/classifier/classifier.page';
import { WebSpeechPlaygroundPage } from './pages/playgrounds/web-speech/web-speech.page';
import { NoteEditorPage } from './pages/labs/note-editor/note-editor.page';
import { ConsumerHardwareAnalysisPage } from './pages/dashboards/consumer-hardware-analysis/consumer-hardware-analysis.page';
import { InstructionFollowingPage } from './pages/dashboards/instruction-following/instruction-following.page';
import { ModelFamilyPickerComponent } from './pages/dashboards/instruction-following/components/model-family-picker/model-family-picker.component';
import { ClassifierStatusComponent } from './pages/demos/components/classifier-status/classifier-status.component';
import { System1TicketRouterDemoComponent } from './pages/demos/features/system1-ticket-router-demo.component';
import { LiveDraftGuardrailsDemoComponent } from './pages/demos/features/live-draft-guardrails-demo.component';
import { ChameleonAdaptiveUiDemoComponent } from './pages/demos/features/chameleon-adaptive-ui-demo.component';
import { NlCatalogMatcherDemoComponent } from './pages/demos/features/nl-catalog-matcher-demo.component';
import { System1System2CascadeDemoComponent } from './pages/demos/features/system1-system2-cascade-demo.component';
import { SmartClipboardPasteDemoComponent } from './pages/demos/features/smart-clipboard-paste-demo.component';
import { FocusNotificationShieldDemoComponent } from './pages/demos/features/focus-notification-shield-demo.component';
import { InstantFormAutofillDemoComponent } from './pages/demos/features/instant-form-autofill-demo.component';

@NgModule({
  declarations: [
    AppComponent,
    ChatPage,
    LayoutComponent,
    HeaderComponent,
    SidebarComponent,
    TranslationPage,
    WritingAssistancePage,
    PrivacyPolicyPage,
    TermsOfServicePage,
    ExtensionLandingPage,
    HistoryListComponent,
    FirstCreateShouldFullyLoadTheModelPage,
    LargeContextSummarizationLatencyPage,
    ColdStartAvailabilityPage,
    BugsPage,
    PromptCodeModal,
    TranslationCodeModal,
    WritingAssistanceCodeModal,
    EvalsPage,
    DemosPage,
    GetStartedPage,
    CheckAvailabilityPage,
    TrackingDownloadPage,
    AbortingOperationsPage,
    DocsErrorsPage,
    DocsHomePage,
    PromptApiPage,
    SummarizerApiPage,
    WriterApiPage,
    RewriterApiPage,
    TranslatorApiPage,
    LanguageDetectorApiPage,
    ProofreaderApiPage,
    SemanticEmbedderApiPage,
    ClassifierApiPage,
    PromptPlaygroundPage,
    SummarizerPlaygroundPage,
    WriterPlaygroundPage,
    RewriterPlaygroundPage,
    TranslatorPlaygroundPage,
    LanguageDetectorPlaygroundPage,
    ProofreaderPlaygroundPage,
    SemanticEmbedderPlaygroundPage,
    ClassifierPlaygroundPage,
    WebSpeechPlaygroundPage,
    NoteEditorPage,
    ConsumerHardwareAnalysisPage,
    InstructionFollowingPage,
    ModelFamilyPickerComponent,
    DemoLayoutComponent,
    DemoPreviewComponent,
    SafeHtmlPipe,
    TranslationDemoComponent,
    SummarizationDemoComponent,
    ProofreadingDemoComponent,
    ToneChangerDemoComponent,
    BrainstormingDemoComponent,
    WriteJavascriptDemoComponent,
    WriteHtmlCssDemoComponent,
    Eli5DemoComponent,
    SqlGeneratorDemoComponent,
    WriteEmailDemoComponent,
    OcrDemoComponent,
    ImageDescriptionDemoComponent,
    ExplainMemeDemoComponent,
    FridgeRecipeDemoComponent,
    ImageCategorizationDemoComponent,
    AudioTranscriptionDemoComponent,
    MeetingNotesDemoComponent,
    AudioSummarizationDemoComponent,
    StructuredJsonDemoComponent,
    ExtractEntitiesDemoComponent,
    ImageAudioQueryDemoComponent,
    ReceiptToJsonDemoComponent,
    EmbedderStatusComponent,
    ClassifierStatusComponent,
    DocumentChatDemoComponent,
    SemanticSearchDemoComponent,
    SmartTriageDemoComponent,
    DuplicateDetectorDemoComponent,
    ClusterLabelDemoComponent,
    SemanticCacheDemoComponent,
    CommandPaletteDemoComponent,
    SemanticWordGameDemoComponent,
    ApiStatusComponent,
    LiveTranslatedCaptionsDemoComponent,
    SpeakToFillDemoComponent,
    AsrQualityTiersDemoComponent,
    ContextualBiasingDemoComponent,
    PolyglotChatDemoComponent,
    ProofreaderInlineDemoComponent,
    UniversalInboxDemoComponent,
    TonePadDemoComponent,
    SummarizerMatrixDemoComponent,
    ReplyComposerDemoComponent,
    DictateAndPolishDemoComponent,
    CameraQaDemoComponent,
    DrawAndGuessDemoComponent,
    StoryTimeDemoComponent,
    ToolCallingDemoComponent,
    ScreenshotToCodeDemoComponent,
    RegexLabDemoComponent,
    CsvQaDemoComponent,
    SessionBranchingDemoComponent,
    LocalizationQaDemoComponent,
    OmniboxDemoComponent,
    ModerationCascadeDemoComponent,
    StudyKitDemoComponent,
    PhotoSearchDemoComponent,
    TongueTwisterDemoComponent,
    MysteryLanguageDemoComponent,
    System1TicketRouterDemoComponent,
    LiveDraftGuardrailsDemoComponent,
    ChameleonAdaptiveUiDemoComponent,
    NlCatalogMatcherDemoComponent,
    System1System2CascadeDemoComponent,
    SmartClipboardPasteDemoComponent,
    FocusNotificationShieldDemoComponent,
    InstantFormAutofillDemoComponent,
    AutoScrollDirective,
    CortexPage,
    CortexInsightsPage,
    DecisionsBenchmarkPage,
    CortexFilterDropdownComponent,
    CortexShareModalComponent,
    CortexExtensionModalComponent,
    AxonTestStatusBadgeComponent,
    CodeSnippetComponent,
    DocsSectionHeaderComponent,
    PracticeComparisonComponent,
    PracticeMockComponent,
    BestPracticesPage,
    SessionManagementPage,
    PerformancePage,
    StreamingPage,
    StructuredOutputPage,
    UserExperiencePage,

    // Modals
     CodeModal,
     MarkdownPipe,
     MarkdownRendererComponent,
     ChatComponent,
     PromptInputComponent,
     CodeEditorComponent,
     WritingAssistanceInputComponent,
     AttachmentModalComponent,
     CameraModalComponent,
     AudioRecordingModalComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    ReactiveFormsModule,
    FormsModule,
    DialogModule,
    DragDropModule,
    LatencyLoaderComponent,
    ServiceWorkerModule.register('ngsw-worker.js', {
      enabled: !isDevMode(),
      // Register the ServiceWorker as soon as the application is stable
      // or after 30 seconds (whichever comes first).
      registrationStrategy: 'registerWhenStable:30000'
    }),
  ],
  providers: [
    { provide: TitleStrategy, useClass: WebAiTitleStrategy },
    provideBrowserGlobalErrorListeners(),
    provideClientHydration(withEventReplay()),
    provideHttpClient(withFetch()),
    provideZoneChangeDetection({ eventCoalescing: true }),

    // Axon
    AxonTestSuiteExecutor,

    // Language Detector
    LanguageDetectorShortStringColdStartAxonTest,
    LanguageDetectorShortStringWarmStartAxonTest,

    // Translator
    TranslatorShortStringEnglishToFrenchColdStartAxonTest,
    TranslatorShortStringEnglishToFrenchWarmStartAxonTest,

    // Summarizer
    SummarizerLongNewsArticleColdStartAxonTest,
    SummarizerLongNewsArticleWarmStartAxonTest,
    SummarizerLongNewsArticleSpeedColdStartAxonTest,
    SummarizerLongNewsArticleSpeedWarmStartAxonTest,
    SummarizerMaxContextColdStartAxonTest,
    SummarizerMaxContextWarmStartAxonTest,

    // Prompt API Text
    PromptTextFactAnalysisColdStartAxonTest,
    PromptTextEthicalAndCreativeColdStartAxonTest,
    PromptTextTechnicalChallengeStartAxonTest,
    PromptTextLongDocumentSummarizationColdStartAxonTest,
    PromptTextLongDocumentSummarizationWarmStartAxonTest,

    // Prompt API Image
    PromptImageOcrHandwrittenLetter1ColdStartAxonTest,
    PromptImageOcrHandwrittenLetter2ColdStartAxonTest,
    PromptImageOcrHandwrittenLetter3ColdStartAxonTest,
    PromptImageOcrHandwrittenName1ColdStartAxonTest,
    PromptImageOcrHandwrittenName2ColdStartAxonTest,
    PromptImageOcrHandwrittenName3ColdStartAxonTest,
    PromptImageOcrComputerFontColdStartAxonTest,
    PromptImageDescribeColdStartAxonTest,
    PromptImageExplainMemeColdStartAxonTest,
    PromptImageExplainEmotionColdStartAxonTest,

    // Prompt API Audio
    PromptAudioTranscription119ColdStartAxonTest,
    PromptAudioTranscription4167ColdStartAxonTest,
    PromptAudioTranscription46ColdStartAxonTest,
    PromptAudioTranscription5670ColdStartAxonTest,
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }