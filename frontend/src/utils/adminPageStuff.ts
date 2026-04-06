export const adminPagePanelHeaders = {
    users:{
        headers:['username','online', 'role', '-'],
        data:['username','_id','email','online','role','-']
    },
    offers:{
        headers:['title','stock', 'currency', 'price'],
        data:['title','_id','email','stock','currency','price']
    },
}

//typescript hatası almamak için 
export type adminPageAllTypes =  "users" | "offers"
export type SecondKey = keyof typeof secondSelectOptions  // secondSelectOptions içindeki keylerin bulunduğu type -> 'Offer' 
export type ThirdKey = keyof typeof thirdSelectOptions    // thirdSelectOptions içindeki keylerin bulunduğu type -> 'Lol' | 'Valorant' 

export const neededSelectCount = { users: 1, offers: 3 }   // UIda kaç selecte ihtiyacı olduğunu gösteren data

//İlk selector datası
export const firstSelectDefaultValue = {value : 'users', label  :'Users'}  // sayfa açılınca 1.selecte atanan data

export const firstSelectOptions = [    // 1.selectin içinden seçildiği options data havuzu
        {value : 'users', label  :'Users'},
        {value : 'offers', label  :'Offers'}
    ]

export const secondSelectOptions = {   // 2.selectin içinden seçildiği options data havuzu
    offers: [{ value: "Lol", label: "Lol" },
     { value: "Valorant", label: "Valorant" }]
}

export const thirdSelectOptions = {    // 3.selectin içinden seçildiği options data havuzu
    Lol: [{ value: "Account", label: "Account" },
        { value: "Boost", label: "Boost" },
        { value: "Coach", label: "Coach" },
        { value: "RP", label: "RP" }
    ],
    Valorant: [{ value: "Account", label: "Account" },
        { value: "Boost", label: "Boost" },
        { value: "Coach", label: "Coach" },
        { value: "VP", label: "VP" }
    ],
}