/**
 * Typed Anchor IDL for the AI Vault program, in the format `anchor build` (0.29) emits
 * to target/types/ai_vault.ts. It mirrors src/idl/ai_vault.json exactly; Anchor camelCases
 * account names here ("vaultAccount") and pascal-cases them back for the discriminator.
 */
export type AiVault = {
  version: "0.1.0";
  name: "ai_vault";
  instructions: [
    {
      name: "initializeVault";
      accounts: [
        { name: "vault"; isMut: true; isSigner: false },
        { name: "user"; isMut: true; isSigner: true },
        { name: "systemProgram"; isMut: false; isSigner: false },
      ];
      args: [];
    },
    {
      name: "depositPoints";
      accounts: [
        { name: "vault"; isMut: true; isSigner: false },
        { name: "owner"; isMut: false; isSigner: false },
        { name: "user"; isMut: false; isSigner: true },
      ];
      args: [{ name: "amount"; type: "u64" }];
    },
    {
      name: "withdrawPoints";
      accounts: [
        { name: "vault"; isMut: true; isSigner: false },
        { name: "owner"; isMut: false; isSigner: false },
        { name: "user"; isMut: false; isSigner: true },
      ];
      args: [{ name: "amount"; type: "u64" }];
    },
  ];
  accounts: [
    {
      name: "vaultAccount";
      type: {
        kind: "struct";
        fields: [
          { name: "owner"; type: "publicKey" },
          { name: "balance"; type: "u64" },
          { name: "interactions"; type: "u64" },
        ];
      };
    },
  ];
  errors: [
    { code: 6000; name: "InvalidAmount"; msg: "Amount must be greater than zero." },
    { code: 6001; name: "InsufficientFunds"; msg: "Insufficient balance in the vault." },
  ];
};

export const IDL: AiVault = {
  version: "0.1.0",
  name: "ai_vault",
  instructions: [
    {
      name: "initializeVault",
      accounts: [
        { name: "vault", isMut: true, isSigner: false },
        { name: "user", isMut: true, isSigner: true },
        { name: "systemProgram", isMut: false, isSigner: false },
      ],
      args: [],
    },
    {
      name: "depositPoints",
      accounts: [
        { name: "vault", isMut: true, isSigner: false },
        { name: "owner", isMut: false, isSigner: false },
        { name: "user", isMut: false, isSigner: true },
      ],
      args: [{ name: "amount", type: "u64" }],
    },
    {
      name: "withdrawPoints",
      accounts: [
        { name: "vault", isMut: true, isSigner: false },
        { name: "owner", isMut: false, isSigner: false },
        { name: "user", isMut: false, isSigner: true },
      ],
      args: [{ name: "amount", type: "u64" }],
    },
  ],
  accounts: [
    {
      name: "vaultAccount",
      type: {
        kind: "struct",
        fields: [
          { name: "owner", type: "publicKey" },
          { name: "balance", type: "u64" },
          { name: "interactions", type: "u64" },
        ],
      },
    },
  ],
  errors: [
    { code: 6000, name: "InvalidAmount", msg: "Amount must be greater than zero." },
    { code: 6001, name: "InsufficientFunds", msg: "Insufficient balance in the vault." },
  ],
};
