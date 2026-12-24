export interface ComponentEntry {
  component_id: string;
  item_type: 'component';
  glyph: string;
  variants: string | null;
  is_kangxi_radical: boolean;
  kangxi_no: number | null;
  stroke_count: number;
  han_viet: string;
  pinyin: string | null;
  meaning_vi: string;
  meaning_en?: string;
  distinct_char_count?: number;
}

export interface CharacterSlot {
  step: number;
  zone: string;
  component_id: string;
  glyph: string;
  display_label: string;
  han_viet?: string;
  role?: string;
}

export interface CharacterComponentRef {
  component_id: string;
  glyph: string;
  han_viet?: string;
  pinyin?: string;
  role?: string;
  depth?: number;
}

export interface CharacterEntry {
  char_id: string;
  item_type: 'character';
  char: string;
  traditional?: string;
  han_viet: string;
  pinyin: string;
  pinyin_ascii?: string;
  meaning_vi: string;
  meaning_en?: string;
  hsk_first_level?: number;
  primary_radical_id?: string;
  pattern_id?: string;
  slot_count?: number;
  structure_ids?: string;
  exercise_enabled?: boolean;
  slots?: CharacterSlot[];
  components?: CharacterComponentRef[];
  breakdown_vi?: string;
  breakdown_en?: string;
  mnemonic_vi?: string;
  mnemonic_en?: string;
  examples?: string[];
  examples_en?: string[];
}

export interface VocabSense {
  vocab_id: string;
  pos_en?: string;
  pos_vi?: string;
  meaning_vi: string;
  meaning_en?: string;
  usage_note?: string | null;
  example_zh?: string | null;
  example_pinyin?: string | null;
  example_vi?: string | null;
  example_en?: string | null;
}

export interface VocabEntry {
  word_group_id: string;
  item_type: 'word';
  hsk_level?: number;
  word: string;
  char_count?: number;
  char_ids?: string[];
  han_viet?: string;
  pinyin: string;
  pinyin_spoken?: string;
  pinyin_ascii?: string;
  primary_pos_en?: string;
  combined_meaning_vi: string;
  combined_meaning_en?: string;
  primary_sense?: VocabSense;
  senses?: VocabSense[];
}

export interface ConfusablePair {
  pair_id: string;
  item_type: string;
  item_a_id: string;
  item_a: string;
  item_b_id: string;
  item_b: string;
  confusion_type: string;
  exclude_in_audio_only?: boolean;
  note_vi: string;
}

export interface ConfusablesDb {
  by_item_id: Record<string, ConfusablePair[]>;
  pairs?: ConfusablePair[];
}

export interface CastMember {
  id: string;
  name_zh: string;
  short_zh: string;
  pinyin: string;
  role_vi: string;
  role_en?: string;
  setting?: string;
  emoji: string;
  color: string;
  avatar_url: string | null;
}

export interface MasterData {
  components: Record<string, ComponentEntry>;
  characters: Record<string, CharacterEntry>;
  vocab: Record<string, VocabEntry>;
  supplementalVocab: Record<string, VocabEntry>;
  confusables: ConfusablesDb;
  cast: Record<string, CastMember>;
}

export interface LocalizedTitle {
  zh: string;
  pinyin?: string;
  vi: string;
  en?: string;
}

export interface DialogueToken {
  text: string;
  ref_id: string | null;
}

export interface DialogueLine {
  line_id: string;
  speaker_id: string;
  zh: string;
  pinyin: string;
  vi: string;
  en?: string;
  tokens: DialogueToken[];
}

export interface PreListeningQuestion {
  id: string;
  question_zh: string;
  options: Array<{ key: string; zh: string }>;
  answer: string;
}

export interface GrammarPoint {
  grammar_id: string;
  title_zh: string;
  title_vi: string;
  title_en?: string;
  explanation_vi: string;
  explanation_en?: string;
  sub_points?: Array<string | { title?: string; zh?: string; vi?: string; en?: string; note?: string }>;
  read_aloud?: Array<{
    zh: string;
    pinyin?: string;
    vi?: string;
    en?: string;
    audio?: string | null;
  }>;
  mini_practice?: Array<{
    prompt_zh?: string;
    prompt_vi?: string;
    answer_zh?: string;
    options?: Array<{ key: string; zh: string }>;
    answer?: string;
  }>;
  practice?: Array<{
    a?: string;
    b?: string;
    sample?: string;
  }>;
}

export interface IndexedGrammarPoint extends GrammarPoint {
  lesson_id: string;
  lesson_no: number;
  hsk_level: number;
  part_id: string;
  page_id: string;
}

export interface LessonPageBase {
  page_id: string;
  type: string;
  label_vi: string;
}

export interface ObjectivesWarmupPage extends LessonPageBase {
  type: 'objectives_warmup';
  objectives: Array<{ vi: string; en?: string }>;
  warm_up: {
    exType: string;
    label_vi?: string;
    pairs: Array<{
      key?: string;
      zh: string;
      pinyin?: string;
      vi: string;
      en?: string;
      emoji?: string;
      image_url?: string | null;
    }>;
  } | null;
}

export interface DialogueLessonPage extends LessonPageBase {
  type: 'dialogue_lesson';
  scene: { zh: string; vi: string; en?: string };
  pre_listening: PreListeningQuestion[] | null;
  audio_dialogue?: string | null;
  audio_vocab?: string | null;
  new_vocab_ids: string[];
  lines: DialogueLine[];
  tips: Array<{ title: string; title_en?: string; zh?: string; vi: string; en?: string }>;
  sentence_match?: {
    exType: string;
    pairs: Array<{ zh: string; vi: string; en?: string }>;
  } | null;
  grammar_points: GrammarPoint[];
}

export interface ClozeBankBlock {
  title?: string;
  options: Array<{ key: string; zh: string }>;
  items: Array<{ id: string; prompt_zh: string; answer: string | string[] }>;
}

export interface ExtraWordsExBBlock {
  saymei_no?: number;
  title?: string;
  title_vi?: string;
  type: 'word_cloze' | 'odd_one_out';
  cloze_box?: string[];
  items: Array<{
    no: number;
    sentence?: string;
    items?: string[];
    en?: string;
    vi?: string;
    answer: string;
  }>;
}

export interface ExtraSoundsWarmup {
  tone_marks?: Array<{ no: number; zh: string; base: string; tone: number; en?: string; vi?: string; answer: string }>;
  similar_syllables?: Array<{ no: number; zh: string; en?: string; vi?: string; options: string[]; answer: string }>;
  tone_sandhi?: Array<{ no: number; zh: string; en?: string; vi?: string; options: string[]; answer: string }>;
}

export interface ExtraUnscrambleItem {
  no: number;
  tiles: string[];
  tiles_vi?: string[];
  en?: string;
  vi?: string;
  answer: string;
}

export interface ExtraErrorCorrectionPage extends LessonPageBase {
  type: 'extra_error_correction';
  items: Array<{
    no: number;
    wrong: string;
    wrong_vi?: string;
    en?: string;
    vi?: string;
    answer: string;
    accepted_answers?: string[];
  }>;
}

export interface ExtraListeningStory {
  saymei_no?: number;
  title: string;
  title_vi?: string;
  audio: string;
  text: string;
  questions_tf?: Array<{ no: number; statement: string; en?: string; vi?: string; answer: boolean }>;
  questions_mcq?: Array<{ no: number; q: string; options: string[]; answer: string }>;
}

export interface ExtraListeningReadingPage extends LessonPageBase {
  type: 'extra_listening_reading';
  stories: ExtraListeningStory[];
}

export interface ExtraCheckpointReviewPage extends LessonPageBase {
  type: 'extra_checkpoint_review';
  review_id: string;
  title: string;
  title_vi?: string;
  best_reply?: Array<{ no: number; prompt: string; options: string[]; answer: string }>;
  cloze_box?: string[];
  cloze?: Array<{ no: number; sentence: string; answer: string }>;
  reading_mcq?: Array<{ no: number; passage: string; q: string; options: string[]; answer: string }>;
  unscramble?: ExtraUnscrambleItem[];
}

export interface ComprehensiveExercisesPage extends LessonPageBase {
  type: 'comprehensive_exercises';
  cloze_bank?: ClozeBankBlock | null;
  cloze_banks?: ClozeBankBlock[];
  extra_words_ex_b?: ExtraWordsExBBlock[];
  describe_pictures?: Array<{
    id: string;
    image_url?: string | null;
    fallback_en?: string;
    template_zh?: string;
    sample_answer_zh: string;
  }>;
}

export interface SpeakDeckPage extends LessonPageBase {
  type: 'speak_deck_page';
  exType: string;
  mode?: string;
  deck_items: Array<{ zh: string; pinyin?: string; vi: string; en?: string }>;
}

export interface GuideBonusPage extends LessonPageBase {
  type: 'guide_bonus';
  tongue_twister?: {
    audio?: string | null;
    lines: Array<{ zh: string; pinyin?: string; vi: string; en?: string }>;
  } | null;
  bonus_content?: {
    id?: string;
    title_zh: string;
    title_vi: string;
    title_en?: string;
    note_vi: string;
    note_en?: string;
  } | null;
  classroom_activity_guide?: {
    vi: string;
    en?: string;
    ai_roleplay_prompt?: string;
  } | null;
  learning_summary?: {
    range?: string;
    checklist_vi: string[];
    checklist_en?: string[];
  } | null;
}

export interface PronunciationRulesPage extends LessonPageBase {
  type: 'pronunciation_rules';
  audio?: string | null;
  sections: Array<{
    title: string;
    title_en?: string;
    explanation_vi: string;
    explanation_en?: string;
    examples?: Array<{ syllable?: string; char?: string; zh?: string; pinyin?: string; vi?: string; en?: string }>;
    initials?: string[];
    finals?: string[];
    tone_drill_syllables?: string[];
  }>;
}

export interface PronunciationDrillsPage extends LessonPageBase {
  type: 'pronunciation_drills';
  audio?: string | null;
  sounds_warmup?: ExtraSoundsWarmup | null;
  exercises: Array<{
    exType: string;
    label_vi?: string;
    target_char_ids?: string[];
    items?: Array<{
      prompt_vi: string;
      prompt_en?: string;
      image_url?: string | null;
      emoji?: string;
      answer: string;
    }>;
  }>;
}

export interface WorkbookCharLessonPage extends LessonPageBase {
  type: 'workbook_char_lesson';
  strokes?: Array<{ name_zh: string; pinyin?: string; vi: string; en?: string }>;
  stroke_order_rule?: { rule_zh: string; rule_vi: string; rule_en?: string; example_char?: string };
  stroke_order_rules?: Array<{ rule_zh: string; rule_vi: string; rule_en?: string; example_char?: string }>;
  structures?: Array<{ type_zh: string; vi: string; en?: string; examples?: string[] }>;
  radicals?: Array<{ name_zh: string; glyph: string; example?: string }>;
  copy_words?: string[];
  similar_chars?: {
    pair: string[];
    examples: Array<{ char: string; words: string[]; sentence: string }>;
  };
  polyphonic_char?: {
    char: string;
    readings: Array<{ word: string; pinyin: string; sentence: string }>;
  };
}

export interface RadicalPracticePage extends LessonPageBase {
  type: 'radical_practice';
  target_component_ids: string[];
  exercises: string[];
  radical_to_char_links?: Array<{ component_id: string; char_ids: string[] }>;
}

export interface CharacterWritingPage extends LessonPageBase {
  type: 'character_writing';
  target_char_ids: string[];
  exercises: string[];
  auto_confusable_check?: boolean;
  char_to_word_links?: Array<{ char_id: string; vocab_ids: string[] }>;
}

export interface SentenceWritingPage extends LessonPageBase {
  type: 'sentence_writing';
  word_blind_write_ids: string[];
  sentence_prompts: Array<{ vi: string; en?: string; answer_zh: string }>;
  unscramble_items?: ExtraUnscrambleItem[];
}

export interface SimQuestion {
  q: number;
  zh?: string;
  pinyin?: string;
  passage_zh?: string;
  question_zh?: string;
  given?: string;
  target_char?: string;
  target_pinyin?: string;
  answer_word?: string;
  prompt_word?: string;
  sample?: string;
  transcript?: string;
  image_url?: string;
  option_images?: Array<{ key: string; url: string }>;
  options?: Array<{ key: string; zh?: string; emoji?: string; image_url?: string | null }>;
  answer?: string;
  inputType?: 'choice' | 'hanzi' | 'sentence';
}

export interface SimExample {
  label?: string;
  zh?: string;
  pinyin?: string;
  question_zh?: string;
  question_pinyin?: string;
  options?: Array<{ key: string; zh: string; pinyin?: string }>;
  answer?: string;
  answer_note?: string;
  option_images?: Array<{ key: string; url: string }>;
  image_url?: string;
  prompt_word?: string;
  sample?: string;
}

export interface SimPart {
  part: string;
  range?: string;
  instruction_vi: string;
  template?:
    | 'per_question_images'
    | 'image_bank_match'
    | 'bank_cloze'
    | 'radical_cloze'
    | 'mcq'
    | 'pinyin_to_hanzi'
    | 'image_sentence';
  imageMode?: 'per_question' | 'bank_af' | 'none';
  example?: SimExample;
  bankImages?: Array<{ key: string; url: string; isExample?: boolean }>;
  bank?: Array<{ key: string; zh: string; isExample?: boolean }>;
  questions: SimQuestion[];
}

export interface SimulatedPracticeListeningPage extends LessonPageBase {
  type: 'simulated_practice_listening';
  audio?: string | null;
  parts: SimPart[];
}

export interface SimulatedPracticeReadingPage extends LessonPageBase {
  type: 'simulated_practice_reading';
  parts: SimPart[];
}

export interface RandomizedReviewPage extends LessonPageBase {
  type: 'randomized_review';
  listen_to_build_hanzi?: Array<{ zh: string; tokens: string[] }>;
  pool_config?: {
    vocab_ids?: string;
    char_ids?: string;
    exercise_mix?: string[];
    enable_auto_confusable_diff?: boolean;
  };
}

export interface NarrativeLessonPage extends LessonPageBase {
  type: 'narrative_lesson';
  scene?: { zh: string; vi?: string; en?: string };
  audio_dialogue?: string | null;
  audio_vocab?: string | null;
  new_vocab_ids?: string[];
  pre_listening?: PreListeningQuestion[] | null;
  pre_listening_tf?: Array<{ statement: string; answer: boolean }>;
  paragraph: {
    zh: string;
    pinyin?: string;
    vi?: string;
    en?: string;
    tokens?: Array<{ text: string; ref_id?: string | null; char_id?: string | null; punct?: boolean }>;
  };
  post_reading_mcq?: Array<{ q: string; options: string[]; answer: string }>;
  grammar_points?: GrammarPoint[];
}

export interface WordExpansionPage extends LessonPageBase {
  type: 'word_expansion';
  source_words?: Array<{ zh: string; pinyin?: string }>;
  new_compounds?: Array<{ zh: string; pinyin?: string; from?: string[]; vi?: string; en?: string }>;
  cloze?: Array<{ no: number; sentence: string; pinyin?: string; answer: string }>;
}

export interface WordBankPage extends LessonPageBase {
  type: 'word_bank';
  themes?: Array<{ theme: string; words: string[] }>;
  collocations?: string[];
  cloze?: Array<{ no: number; sentence: string; answer: string }>;
}

export interface Hsk2WritingPracticePage extends LessonPageBase {
  type: 'hsk2_writing_practice';
  radical_assembly?: {
    options: Record<string, string>;
    items: Array<{ q_no: number; pinyin: string; given: string; target_char: string; answer: string }>;
  };
  pinyin_to_hanzi?: Array<{ q_no: number; sentence: string; target_pinyin: string; answer: string }>;
}

export interface Hsk3WritingPracticePage extends LessonPageBase {
  type: 'hsk3_writing_practice';
  pinyin_to_hanzi?: Array<{ q_no: number; sentence: string; target_pinyin: string; answer: string }>;
  sentence_making?: Array<{ q_no: number; prompt_word: string; sample?: string }>;
}

export type LessonPage =
  | ObjectivesWarmupPage
  | DialogueLessonPage
  | NarrativeLessonPage
  | ComprehensiveExercisesPage
  | SpeakDeckPage
  | GuideBonusPage
  | PronunciationRulesPage
  | PronunciationDrillsPage
  | WordExpansionPage
  | WordBankPage
  | WorkbookCharLessonPage
  | RadicalPracticePage
  | CharacterWritingPage
  | SentenceWritingPage
  | Hsk2WritingPracticePage
  | Hsk3WritingPracticePage
  | ExtraErrorCorrectionPage
  | ExtraListeningReadingPage
  | ExtraCheckpointReviewPage
  | SimulatedPracticeListeningPage
  | SimulatedPracticeReadingPage
  | RandomizedReviewPage;

export interface LessonPart {
  part_id: string;
  part_no: number;
  label_vi: string;
  pages: LessonPage[];
}

export interface LessonData {
  lesson_id: string;
  hsk_level: number;
  lesson_no: number;
  title: LocalizedTitle;
  default_settings?: {
    show_pinyin?: boolean;
    audio_base_tb?: string;
    audio_base_wb?: string;
  };
  vocab_ids: string[];
  char_ids: string[];
  parts: LessonPart[];
}

export interface MockTestData {
  test_id: string;
  hsk_level: number;
  title: LocalizedTitle;
  duration_minutes: number;
  audio?: string;
  sections: Array<{
    section: 'listening' | 'reading' | 'writing';
    label_vi: string;
    parts: SimPart[];
  }>;
}

export interface ManifestLessonSummary {
  lesson_id: string;
  hsk_level: number;
  lesson_no: number;
  title: LocalizedTitle;
  file: string;
  vocab_count: number;
  char_count: number;
  grammar_count: number;
  page_count: number;
  vocab_ids: string[];
  char_ids: string[];
}

export interface ManifestMockTestSummary {
  test_id: string;
  hsk_level: number;
  title: LocalizedTitle;
  duration_minutes: number;
  file: string;
  audio?: string;
  question_count: number;
}

export interface ManifestCourse {
  course_id: 'hsk1' | 'hsk2' | 'hsk3';
  level: number;
  title_zh: string;
  title_vi: string;
  subtitle_vi: string;
  available: boolean;
  lessons: ManifestLessonSummary[];
  mock_tests: ManifestMockTestSummary[];
}

export interface CourseManifest {
  generated_at: string;
  courses: ManifestCourse[];
  grammar_points: IndexedGrammarPoint[];
}
