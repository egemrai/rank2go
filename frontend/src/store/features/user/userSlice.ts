import { PayloadAction, createAsyncThunk, createSlice } from "@reduxjs/toolkit"
import * as offers_api from "../../../network/offers_api"
import { User } from "../../../models/user"


// interface User {
//     _id: string
//     username: string
//     email?: string
//     role?: string
// }



interface UserState{
    user: User | null
    loading: boolean
}

const initialState: UserState = {
    user: null,
    loading:false
}

const userSlice = createSlice({
    name: "user",
    initialState,
    reducers: {
        clearUser: (state) => {
            state.user = null  
        },
    },
      extraReducers: (builder) => {
        builder
            .addCase(fetchUser.pending, (state) => {
                state.loading = true
                })
            .addCase(fetchUser.fulfilled, (state, action) => {
                state.user = action.payload
                state.loading = false
                })
            .addCase(fetchUser.rejected, (state) => {
                state.loading = false
                })
      },
})

export const fetchUser = createAsyncThunk(
  "user/fetchUser",
  async () => {
    const currentUser = await offers_api.getLoggedInUser()
    return currentUser
  }
)


export const {clearUser} = userSlice.actions

export default userSlice.reducer