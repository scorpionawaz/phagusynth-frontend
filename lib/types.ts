export interface CustomSectionSpec {
  name: string;
  cols: number;
  pill_type?: "capsule" | "round_tablet" | "scored_oval" | null;
  state_mode: "mixed" | "all_intact" | "all_popped" | "all_crushed";
}

export interface PhysicsParams {
  glare_intensity: number;
  crinkle_depth: number;
  fold_count: number;
  fold_angle_deg: number;
  camera_tilt_deg: number;
  popped_ratio: number;
  crushed_ratio: number;
  sensor_noise: number;
  motion_blur: number;
  chromatic_aberration: number;
  enable_lookalike_trap: boolean;
  enable_orientation_trap: boolean;
  grid_rows?: number | null;
  grid_cols?: number | null;
  pill_type?: "capsule" | "round_tablet" | "scored_oval" | null;
  custom_brand_name?: string | null;
  custom_generic_name?: string | null;
  custom_dosage_mg?: number | null;
  custom_theme_rgb?: [number, number, number] | null;
  custom_sections?: CustomSectionSpec[] | null;
}

export interface SlotTruth {
  index: number;
  row: number;
  col: number;
  state: number; // 0=intact, 1=popped, 2=half_crushed
  state_label: string;
  center_norm: [number, number];
  radius_norm: [number, number];
  bbox_prewarp: [number, number, number, number];
  bbox_warped: [number, number, number, number];
  occlusion_ratio: number;
  section_index?: number;
  section_name?: string;
  pill_type?: string | null;
}

export interface SectionTruth {
  section_index: number;
  name: string;
  col_start: number;
  col_end: number;
  rows: number;
  cols: number;
  pill_type: string;
  state_mode: string;
  intact_count: number;
  popped_count: number;
  crushed_count: number;
  slot_indices: number[];
  bbox_prewarp: [number, number, number, number];
  bbox_warped: [number, number, number, number];
}

export interface TextFieldTruth {
  field_name: string;
  text: string;
  rotation_deg: number;
  on_crimp_seam: boolean;
  bbox_prewarp: [number, number, number, number];
  bbox_warped: [number, number, number, number];
  occlusion_ratio: number;
}

export interface SceneGraphRecipe {
  recipe_id: string;
  seed: number;
  image_width: number;
  image_height: number;
  metadata: {
    brand_name: string;
    generic_name: string;
    dosage_mg: number;
    dosage_str: string;
    dosage_confounder_mg: number;
    batch_number: string;
    mfg_date: string;
    exp_date: string;
    manufacturer_code: string;
    gtin: string;
    foil_accent_rgb: [number, number, number];
  };
  topology: {
    rows: number;
    cols: number;
    pill_type: string;
    pill_sheen: number;
  };
  slots: SlotTruth[];
  sections?: SectionTruth[];
  text_fields: Record<string, TextFieldTruth>;
  traps: {
    lookalike_trap_active: boolean;
    lookalike_pairs_used: string[];
    crimp_seam_overlap: boolean;
    orientation_trap_active: boolean;
    exp_rotation_deg: number;
    dosage_confounder_str: string;
  };
  physics: PhysicsParams;
  light_azimuth_deg: number;
  light_elevation_deg: number;
  camera_pitch_deg: number;
  camera_yaw_deg: number;
  camera_roll_deg: number;
  evidence_guaranteed: boolean;
  max_target_occlusion: number;
  degradation_bucket: string;
}

export interface EvaluationTask {
  task_id: string;
  recipe_id: string;
  category: string;
  category_label: string;
  question: string;
  ground_truth: unknown;
  ground_truth_display: string;
  target_bbox_warped?: [number, number, number, number] | null;
  all_target_bboxes?: [number, number, number, number][] | null;
  failure_taxonomy_label: string;
  degradation_bucket: string;
}

export interface TelemetrySnapshot {
  cuda_available: boolean;
  device_name: string;
  vram_used_mb: number;
  vram_total_mb: number;
  vram_percent: number;
  torch_allocated_mb: number;
  torch_reserved_mb: number;
  gpu_utilization_pct: number;
  temperature_c: number;
  power_watts: number;
  throughput_ips: number;
  total_images_synthesized: number;
  last_batch_time_ms: number;
  last_batch_size: number;
}

export interface PreviewResponse {
  recipe: SceneGraphRecipe;
  tasks: EvaluationTask[];
  image_b64: string;
  normal_map_b64: string | null;
  glare_map_b64: string | null;
  render_time_ms: number;
  throughput_ips: number;
  telemetry: TelemetrySnapshot;
}

export interface VLMModelInfo {
  id: string;
  name: string;
  provider: string;
  description: string;
  live_api_configured: boolean;
}

export interface BatchSampleItem {
  recipe_id: string;
  image_url: string;
  degradation_bucket: string;
  glare_intensity: number;
  crinkle_depth: number;
  recipe: SceneGraphRecipe;
}

export interface BatchJobState {
  batch_id: string;
  status: string;
  completed: number;
  saved_images?: number;
  total: number;
  total_tasks?: number;
  progress_pct: number;
  gpu_throughput_ips: number;
  latest_chunk_ips?: number;
  latest_preview_b64?: string;
  gpu_elapsed_sec?: number;
  wall_elapsed_sec?: number;
  download_zip_url?: string;
  download_jsonl_url?: string;
  sample_gallery?: BatchSampleItem[];
  telemetry?: TelemetrySnapshot;
}

export interface SavedBatchRecord {
  batch_id: string;
  created_at: number;
  count: number;
  saved_images: number;
  throughput_ips: number;
  elapsed_sec: number;
  dataset_ready: boolean;
  download_zip_url: string;
  download_jsonl_url: string;
}

export interface ModelPrediction {
  model_id: string;
  model_name: string;
  mode: string;
  raw_response: string;
  normalized_prediction: string;
  passed: boolean;
  score: number;
  iou?: number | null;
  latency_ms: number;
  tokens_used: number;
  failure_category?: string | null;
  reason: string;
  tool_call_name?: string | null;
  tool_call_args?: Record<string, unknown> | null;
}

export interface ArenaToolCallRecord {
  model_id: string;
  model_name: string;
  mode: string;
  tool_call_name?: string | null;
  tool_call_args: Record<string, unknown>;
  latency_ms: number;
  tokens_used: number;
}

export interface ArenaEvent {
  step: number;
  image_index?: number;
  images_tested?: number;
  images_per_call?: number;
  api_calls_per_model?: number;
  total_tasks: number;
  recipe: SceneGraphRecipe;
  task: EvaluationTask;
  image_url: string;
  image_b64: string;
  predictions: ModelPrediction[];
  tool_calls?: ArenaToolCallRecord[];
}

export interface GeminiAvailableModel {
  id: string;
  name: string;
  description: string;
  input_token_limit: number;
  output_token_limit: number;
  supports_image_input: boolean;
  supports_text_output: boolean;
}

export interface GeminiModelsDiscoveryResponse {
  configured: boolean;
  key_source: "server_env" | "session_input" | "none";
  valid: boolean;
  detail: string;
  excluded_count: number;
  models: GeminiAvailableModel[];
}

export interface ArenaScoreboardEntry {
  model_id: string;
  model_name: string;
  passed: number;
  total: number;
  accuracy_pct: number;
  mode: string;
}

export interface ArenaScanRowPrediction {
  model_id: string;
  model_name: string;
  recognized: string;
  raw_response?: string;
  passed: boolean;
  iou?: number | null;
  failure_category?: string;
  reason?: string;
}

export interface ArenaScanSummaryRow {
  category: string;
  ground_truth: string;
  predictions: ArenaScanRowPrediction[];
}

export interface ArenaScanSummary {
  image_index: number;
  brand_name: string;
  dosage_str: string;
  image_url: string;
  degradation_bucket: string;
  all_passed: boolean;
  passed_checks: number;
  total_checks: number;
  rows: ArenaScanSummaryRow[];
}

export interface ArenaStreamState {
  run_id: string;
  status: string;
  benchmark_mode?: "cost_saving" | "express";
  started_at_unix?: number | null;
  images_tested?: number;
  images_passed?: number;
  images_per_call?: number;
  api_calls_per_model?: number;
  completed_tasks: number;
  total_tasks: number;
  scoreboard: ArenaScoreboardEntry[];
  current_event: ArenaEvent | null;
  recent_history: Array<{
    step: number;
    task_id: string;
    category_label: string;
    degradation_bucket: string;
    ground_truth: string;
    image_url: string;
    predictions: ModelPrediction[];
  }>;
  scans_summary?: ArenaScanSummary[];
  report_url?: string | null;
  report_pdf_url?: string | null;
}

export interface FailureGalleryItem {
  id: number;
  task_id: string;
  recipe_id: string;
  model_id: string;
  model_name: string;
  category: string;
  degradation_bucket: string;
  glare_intensity: number;
  crinkle_depth: number;
  camera_tilt_deg: number;
  failure_category: string;
  question: string;
  ground_truth: string;
  raw_response: string;
  normalized_prediction: string;
  image_url: string;
  iou?: number | null;
}

export interface AnalyticsSummary {
  total_evaluations: number;
  models?: Array<{ id: string; name: string }>;
  model_summary: Array<{
    model_id: string;
    model_name: string;
    total: number;
    passed: number;
    accuracy_pct: number;
    avg_latency_ms: number;
  }>;
  glare_curve: Array<Record<string, number | string>>;
  crinkle_curve: Array<Record<string, number | string>>;
  bucket_accuracy: Array<Record<string, number | string | null>>;
  failure_matrix: Array<Record<string, number | string>>;
  failure_gallery: FailureGalleryItem[];
}

export type ComputeServerId = "local" | "cloudrun" | "ngrok";

export type ComputeServerReachability =
  | "checking"
  | "online"
  | "offline"
  | "standby"
  | "starting";

export interface ComputeServerConfig {
  id: ComputeServerId;
  shortName: string;
  label: string;
  hardwareSpec: string;
  description: string;
  url: string;
  isTunnel?: boolean;
}

export interface ComputeServerState {
  config: ComputeServerConfig;
  status: ComputeServerReachability;
  latencyMs: number | null;
  detectedDevice: string | null;
  cudaAvailable: boolean;
  reason?: string;
}
