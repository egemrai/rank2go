import { createAsyncThunk, createSlice } from "@reduxjs/toolkit"
import { User } from "../../../models/user"
import { AccountApiError, getAccount } from "../../../network/account_api"


// interface User {
//     _id: string
//     username: string
//     email?: string
//     role?: string
// }



interface UserState{
    user: User | null
    loading: boolean
    requestId: string | null
}

const initialState: UserState = {
    user: null,
    loading:true,
    requestId:null
}

const userSlice = createSlice({
    name: "user",
    initialState,
    reducers: {
        clearUser: (state) => {
            state.user = null  
            state.loading = false
            state.requestId = null
        },
    },
      extraReducers: (builder) => {
        builder
            .addCase(fetchUser.pending, (state, action) => {
                state.loading = true
                state.requestId = action.meta.requestId
                })
            .addCase(fetchUser.fulfilled, (state, action) => {
                if (state.requestId !== action.meta.requestId) return
                state.user = action.payload
                state.loading = false
                state.requestId = null
                })
            .addCase(fetchUser.rejected, (state, action) => {
                if (state.requestId !== action.meta.requestId) return
                state.loading = false
                state.requestId = null
                })
      },
})

export const fetchUser = createAsyncThunk(
  "user/fetchUser",
  async () => {
    try {
      return await getAccount()
    } catch (error) {
      if (error instanceof AccountApiError && error.status === 401) return null
      throw error
    }
  }
)


export const {clearUser} = userSlice.actions

export default userSlice.reducer
