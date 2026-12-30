// パスワードや更新トークンをコマンドライン、環境変数、作業フォルダに残さない。
import Foundation
import LocalAuthentication
import Security

let args = CommandLine.arguments
guard args.count == 3, ["read","write","delete"].contains(args[1]) else { exit(2) }
let context = LAContext()
context.interactionNotAllowed = true
let find: [CFString: Any] = [
    kSecClass: kSecClassGenericPassword,
    kSecAttrService: "statement-video.youtube",
    kSecAttrAccount: args[2],
    kSecUseAuthenticationContext: context,
]
func checked(_ code: OSStatus) {
    if code == errSecItemNotFound { exit(44) }
    if code != errSecSuccess {
        FileHandle.standardError.write(Data("Keychain OSStatus \(code)\n".utf8))
        exit(1)
    }
}
switch args[1] {
case "read":
    var found: CFTypeRef?
    var query = find
    query[kSecReturnData] = true
    query[kSecMatchLimit] = kSecMatchLimitOne
    checked(SecItemCopyMatching(query as CFDictionary, &found))
    guard let data = found as? Data else { exit(1) }
    FileHandle.standardOutput.write(data)
case "write":
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard !data.isEmpty else { exit(2) }
    var item = find
    item[kSecValueData] = data
    let code = SecItemAdd(item as CFDictionary, nil)
    if code == errSecDuplicateItem {
        checked(SecItemUpdate(find as CFDictionary, [kSecValueData: data] as CFDictionary))
    } else { checked(code) }
default:
    checked(SecItemDelete(find as CFDictionary))
}
