/**
 * 퀵드로우 수업용 Apps Script
 * - 기존 수집기/학습지/갤러리: collector_records 시트에 저장
 * - 생기부 모아 제출: "생기부" 시트에 보기 좋은 열로 저장
 *
 * 배포: 스프레드시트 → 확장 프로그램 → Apps Script → 이 파일 붙여넣기 → 웹 앱 배포
 */

const COLLECTOR_SHEET = "collector_records";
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
  "정확도",
  "사용_생성형AI",
  "추가_개선기능",
  "개선효과",
  "코랩_추가메모",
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

function getOrCreateSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers && headers.length) {
      sh.appendRow(headers);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    }
  } else if (headers && headers.length && sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sh;
}

function getCollectorSheet_() {
  return getOrCreateSheet_(COLLECTOR_SHEET, [
    "classId",
    "objectName",
    "studentId",
    "createdAt",
    "vecJson",
    "metaJson",
  ]);
}

function getStudentRecordSheet_() {
  return getOrCreateSheet_(STUDENT_RECORD_SHEET, STUDENT_RECORD_HEADERS);
}

function noteFromActivity_(act) {
  if (!act || !act.enabled) return "";
  return act.note || "";
}

function flattenStudentRecord_(classId, objectName, r) {
  const meta = r.meta || {};
  const acts = meta.activities || {};
  const colab = acts.colab || {};
  return [
    meta.submittedAt || r.createdAt || new Date().toISOString(),
    meta.name || "",
    meta.class || "",
    meta.number || "",
    meta.record_line || "",
    colab.game_title || "",
    colab.theme_key || "",
    colab.accuracy || "",
    colab.ai_tool || "",
    colab.feature_added || "",
    colab.effect || "",
    colab.extra || "",
    noteFromActivity_(acts.ot),
    noteFromActivity_(acts.principle),
    noteFromActivity_(acts.bias_collector),
    noteFromActivity_(acts.quickdraw_penmouse),
    noteFromActivity_(acts.midjourney),
    noteFromActivity_(acts.share_present),
    meta.free_note || "",
    (meta.uploaded_names || []).join(", "),
    r.studentId || "",
  ];
}

function appendStudentRecords_(classId, objectName, records) {
  const sh = getStudentRecordSheet_();
  // 헤더가 없거나 예전 형식이면 보장
  if (sh.getLastRow() === 0) {
    sh.appendRow(STUDENT_RECORD_HEADERS);
    sh.setFrozenRows(1);
  }
  records.forEach(function (r) {
    sh.appendRow(flattenStudentRecord_(classId, objectName, r));
  });
  // 보기 좋게 열 너비 자동
  try {
    sh.autoResizeColumns(1, STUDENT_RECORD_HEADERS.length);
  } catch (e) {}
  return records.length;
}

function appendCollectorRecords_(classId, objectName, records) {
  const sh = getCollectorSheet_();
  records.forEach(function (r) {
    sh.appendRow([
      classId,
      objectName,
      r.studentId || "anonymous",
      r.createdAt || new Date().toISOString(),
      JSON.stringify(r.vec || []),
      JSON.stringify(r.meta || {}),
    ]);
  });
  return records.length;
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    if (body.action !== "append" && body.action !== "append_student_record") {
      return json_({ ok: false, error: "unsupported action" });
    }
    const classId = body.classId || "collector-submissions-2026";
    const objectName = body.objectName || "object";
    const records = body.records || [];

    const isStudentRecord =
      body.action === "append_student_record" ||
      classId === STUDENT_RECORD_CLASS_ID ||
      objectName === "student-record-hub" ||
      body.targetSheet === "생기부";

    let saved = 0;
    if (isStudentRecord) {
      saved = appendStudentRecords_(classId, objectName, records);
      // 백업용으로 collector_records에도 meta 원본 저장(선택)
      if (body.alsoBackup !== false) {
        appendCollectorRecords_(classId, objectName, records);
      }
    } else {
      saved = appendCollectorRecords_(classId, objectName, records);
    }

    return json_({
      ok: true,
      saved: saved,
      sheet: isStudentRecord ? STUDENT_RECORD_SHEET : COLLECTOR_SHEET,
    });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    const action = ((e.parameter && e.parameter.action) || "").toLowerCase();
    if (action === "list_student_records") {
      const sh = getStudentRecordSheet_();
      const values = sh.getDataRange().getValues();
      const headers = values[0] || STUDENT_RECORD_HEADERS;
      const out = [];
      for (let i = 1; i < values.length; i++) {
        const row = {};
        headers.forEach(function (h, idx) {
          row[h] = values[i][idx];
        });
        out.push(row);
      }
      return json_({ ok: true, sheet: STUDENT_RECORD_SHEET, records: out });
    }

    if (action !== "list") return json_({ ok: false, error: "unsupported action" });

    const classId = e.parameter.classId || "collector-submissions-2026";
    const objectName = e.parameter.objectName || "object";
    const sh = getCollectorSheet_();
    const values = sh.getDataRange().getValues();
    const out = [];
    for (let i = 1; i < values.length; i++) {
      const cId = values[i][0];
      const obj = values[i][1];
      if (cId !== classId || obj !== objectName) continue;
      out.push({
        classId: cId,
        objectName: obj,
        studentId: values[i][2],
        createdAt: values[i][3],
        vec: JSON.parse(values[i][4] || "[]"),
        meta: JSON.parse(values[i][5] || "{}"),
      });
    }
    return json_({ ok: true, records: out });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
