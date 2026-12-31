# Build from source

Check out the release tag matching your package. Use .NET SDK 10 and Node.js 22+ with npm.

```sh
npm ci
npm run build
dotnet build src/JellyBall/JellyBall.csproj -c Release -p:RestoreLockedMode=true -p:DebugType=None -p:DebugSymbols=false
```

Output: `src/JellyBall/bin/Release/net10.0/JellyBall.dll`. The assembly and API identifiers are retained for compatibility. The JavaScript and CSS are embedded in the assembly.

License: [GPL-3.0-only](LICENSE).

Earlier packages named `JellyBall` use the same release tags: for example, `JellyBall` 0.5.3 corresponds to `v0.5.3`.
