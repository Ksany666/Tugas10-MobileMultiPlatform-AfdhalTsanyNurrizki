import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { Reducer } from "@reduxjs/toolkit";
import { api, ApiError } from "./api";
import type { Diary, Draft } from "./api";
import { signedOut } from "./authSlice";
import { clearToken } from "./session";
import type { RootState } from "./store";

type DiaryState = {
  entries: Diary[];
  busy: boolean;
  error: string;
  requestId: string;
};
const initialState: DiaryState = {
  entries: [],
  busy: false,
  error: "",
  requestId: "",
};

type Job = { method: "GET" | "POST" | "PUT" | "DELETE";
  id?: number; data?: Draft };
export const runDiary = createAsyncThunk<Diary[], Job,
  { state: RootState }>("diary/run", async (job, ctx) => {
    const token = ctx.getState().auth.token;
    if (!token) throw new Error("Login dahulu");
    try {
      if (job.method !== "GET") {
        const suffix = job.id ? `/${job.id}` : "";
        await api("/api/diaries" + suffix, job.method, job.data, token);
      }
      return await api<Diary[]>("/api/diaries", "GET", undefined, token);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 &&
          ctx.getState().auth.token === token) {
        try { await clearToken(); } finally { ctx.dispatch(signedOut()); }
      }
      throw err;
    }
});
const slice = createSlice({
  name: "diary",
  initialState,
  reducers: {},
  extraReducers: b => b
    .addCase(signedOut, () => ({ entries: [], busy: false,
      error: "", requestId: "" }))
    .addCase(runDiary.pending, (s,a) => {
      s.busy = true; s.error = ""; s.requestId = a.meta.requestId;
    })
    .addCase(runDiary.fulfilled, (s,a) => {
      if (s.requestId !== a.meta.requestId) return;
      s.entries = a.payload; s.busy = false;
    })
    .addCase(runDiary.rejected, (s,a) => {
      if (s.requestId !== a.meta.requestId) return;
      s.busy = false; s.error = a.error.message || "Request gagal";
    }),
});
const diaryReducer: Reducer<DiaryState> = slice.reducer;
export default diaryReducer;
