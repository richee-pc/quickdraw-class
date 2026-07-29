/**
 * 생기부 전용 Apps Script
 * - 시트명: 생기부
 * - 코랩 결과 카드 + 활동 메모를 열 단위로 저장
 * - 학급(1-1 등)이 날짜로 바뀌지 않도록 텍스트 서식 적용
 */

const STUDENT_RECORD_SHEET = "생기부";
const STUDENT_RECORD_CLASS_ID = "student-record-submissions-2026";

const STUDENT_RECORD_HEADERS = [
  "제출시각",
  "이름",
  "학급",
  "번호",
  "생기부용_한줄",
  "게임제목",
  "테마",
  "탐구초점",
  "정확도",
  "epochs",
  "batch",
  "filters",
  "실험이유",
  "사용_생성형AI",
  "개선전_문제",
  "AI질문요약",
  "추가_개선기능",
  "코랩적용방법",
  "코드변경요약",
  "개선효과",
  "AI답변수정",
  "성장한줄",
  "잘맞힌그림",
  "못맞힌그림",
  "실패가설",
  "개선아이디어",
  "코랩_추가메모",
  "수집기추가장수",
  "OT_팀워크",
  "AI원리",
  "편향_수집기",
  "퀵드로우_펜마우스",
  "미드저니",
  "공유_발표",
  "추가메모",
  "업로드파일",
  "studentId",
];

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function noteFromActivity_(act) {
  if (!act || !act.enabled) return "";
  return act.note || "";
}

function shortText_(v, maxLen) {
  const s = v === null || v === undefined ? "" : String(v);
  if (!s) return "";
  return s.length > maxLen ? s.slice(0, maxLen) + "…" : s;
}

function getStudentRecordSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(STUDENT_RECORD_SHEET);
  const want = STUDENT_RECORD_HEADERS.join("\u0001");

  if (!sh) {
    sh = ss.insertSheet(STUDENT_RECORD_SHEET);
    sh.appendRow(STUDENT_RECORD_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, STUDENT_RECORD_HEADERS.length).setFontWeight("bold");
    return sh;
  }

  const lastCol = Math.max(sh.getLastColumn(), 1);
  const haveArr = sh.getRange(1, 1, 1, lastCol).getValues()[0] || [];
  const have = haveArr.filter(function (x) {
    return String(x || "") !== "";
  }).join("\u0001");

  if (have && have !== want) {
    const stamp = Utilities.formatDate(new Date(), "Asia/Seoul", "yyyyMMdd_HHmm");
    sh.setName(STUDENT_RECORD_SHEET + "_이전백업_" + stamp);
    sh = ss.insertSheet(STUDENT_RECORD_SHEET);
    sh.appendRow(STUDENT_RECORD_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, STUDENT_RECORD_HEADERS.length).setFontWeight("bold");
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(STUDENT_RECORD_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, STUDENT_RECORD_HEADERS.length).setFontWeight("bold");
  }
  return sh;
}

function flattenStudentRecord_(r) {
  const meta = r.meta || {};
  const acts = meta.activities || {};
  const colab = acts.colab || {};
  const card = meta.colab_card || colab.parsed_profile || {};
  const growth = card.growth_log || meta.growth_log || {};

  return [
    meta.submittedAt || r.createdAt || new Date().toISOString(),
    meta.name || card.student_name || "",
    meta.class || card.class_info || "",
    meta.number || "",
    meta.record_line || card.one_line_for_record || growth.growth_one_liner || "",
    colab.game_title || card.game_title || "",
    colab.theme_key || card.theme_key || "",
    card.focus || colab.focus || "",
    colab.accuracy || "",
    colab.epochs != null ? colab.epochs : card.epochs != null ? card.epochs : "",
    colab.batch_size != null ? colab.batch_size : card.batch_size != null ? card.batch_size : "",
    Array.isArray(colab.filters)
      ? colab.filters.join(",")
      : Array.isArray(card.filters)
        ? card.filters.join(",")
        : colab.filters || card.filters || "",
    colab.experiment_reason || card.experiment_reason || "",
    colab.ai_tool || growth.ai_tool || "",
    growth.problem_before || colab.problem_before || "",
    shortText_(growth.ai_prompt_used || colab.ai_prompt_used || "", 180),
    colab.feature_added || growth.feature_added || "",
    growth.how_applied_in_colab || colab.how_applied || "",
    growth.code_change_summary || colab.code_change || "",
    colab.effect || growth.after_effect || "",
    growth.ai_help_note || colab.ai_help_note || "",
    growth.growth_one_liner || "",
    card.success_drawing || colab.success_drawing || "",
    card.fail_drawing || colab.fail_drawing || "",
    card.fail_reason || colab.fail_reason || "",
    card.improvement_idea || colab.improvement_idea || "",
    colab.extra || "",
    card.collector_added != null ? card.collector_added : "",
    noteFromActivity_(acts.ot),
    noteFromActivity_(acts.principle),
    noteFromActivity_(acts.bias_collector),
    noteFromActivity_(acts.quickdraw_penmouse),
    noteFromActivity_(acts.midjourney),
    noteFromActivity_(acts.share_present),
    meta.free_note || "",
    (meta.uploaded_names || []).join(", "),
    r.studentId || "",
  ].map(function (v) {
    return v === null || v === undefined ? "" : v;
  });
}

function appendStudentRecords_(records) {
  const sh = getStudentRecordSheet_();
  const width = STUDENT_RECORD_HEADERS.length;
  records.forEach(function (r) {
    var row = flattenStudentRecord_(r).map(function (v) {
      return v === null || v === undefined ? "" : String(v);
    });
    // 헤더 열 수와 맞추기
    if (row.length < width) {
      while (row.length < width) row.push("");
    } else if (row.length > width) {
      row = row.slice(0, width);
    }
    var last = sh.getLastRow() + 1;
    // offset(rowOffset, columnOffset, numRows, numColumns) — 행 수 1로 고정
    var range = sh.getRange(last, 1).offset(0, 0, 1, width);
    range.setNumberFormat("@");
    range.setValues([row]);
  });
  try {
    sh.autoResizeColumns(1, Math.min(width, 12));
  } catch (e) {}
  return records.length;
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    if (body.action !== "append" && body.action !== "append_student_record") {
      return json_({ ok: false, error: "unsupported action" });
    }
    const records = body.records || [];
    const saved = appendStudentRecords_(records);
    return json_({ ok: true, saved: saved, sheet: STUDENT_RECORD_SHEET });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    const action = ((e.parameter && e.parameter.action) || "").toLowerCase();
    if (action !== "list_student_records" && action !== "list") {
      return json_({ ok: false, error: "unsupported action" });
    }
    const sh = getStudentRecordSheet_();
    const values = sh.getDataRange().getValues();
    if (!values.length) return json_({ ok: true, sheet: STUDENT_RECORD_SHEET, records: [] });
    const headers = values[0];
    const out = [];
    for (let i = 1; i < values.length; i++) {
      const row = {};
      headers.forEach(function (h, idx) {
        row[String(h)] = values[i][idx];
      });
      out.push(row);
    }
    return json_({ ok: true, sheet: STUDENT_RECORD_SHEET, records: out });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
