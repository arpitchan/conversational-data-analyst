import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { SchemaOverview } from '@analyst/shared';

export interface SchemaState {
  overview: SchemaOverview | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: SchemaState = {
  overview: null,
  isLoading: false,
  error: null
};

const schemaSlice = createSlice({
  name: 'schema',
  initialState,
  reducers: {
    fetchSchemaRequested(state) {
      state.isLoading = true;
      state.error = null;
    },
    fetchSchemaSucceeded(state, action: PayloadAction<SchemaOverview>) {
      state.isLoading = false;
      state.overview = action.payload;
    },
    fetchSchemaFailed(state, action: PayloadAction<string>) {
      state.isLoading = false;
      state.error = action.payload;
    }
  }
});

export const { fetchSchemaRequested, fetchSchemaSucceeded, fetchSchemaFailed } =
  schemaSlice.actions;

export default schemaSlice.reducer;
