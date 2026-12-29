// 型検査で読んだ構文木から、コマの時刻だけでは再現できない描画を見つける。
import path from "node:path";
import ts from "typescript";

export const checkSources = (root) => {
  const config = ts.getParsedCommandLineOfConfigFile(path.join(root, "tsconfig.json"), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n")); },
  });
  const program = ts.createProgram(config.fileNames, config.options);
  const errors = [...config.errors, ...ts.getPreEmitDiagnostics(program)];
  if (errors.length) throw new Error(ts.formatDiagnostics(errors, {
    getCurrentDirectory: () => root, getCanonicalFileName: (name) => name, getNewLine: () => "\n",
  }));

  const warnings = [];
  for (const file of program.getSourceFiles()) {
    if (file.isDeclarationFile || !file.fileName.startsWith(path.join(root, "src") + path.sep)) continue;
    const warn = (node, problem) => {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
      warnings.push(`${path.relative(root, file.fileName)}:${line + 1}　${problem}`);
    };
    const visit = (node) => {
      if (ts.isCallExpression(node) && node.expression.getText(file) === "Math.random") {
        warn(node, "Math.random() はコマごとに変わります。ばらつきには hash() を使ってください");
      }
      if (ts.isJsxAttribute(node) && node.name.getText(file) === "style" && node.initializer && ts.isJsxExpression(node.initializer)) {
        const style = node.initializer.expression;
        if (style && ts.isObjectLiteralExpression(style)) {
          for (const prop of style.properties) {
            if (ts.isPropertyAssignment(prop) && ["animation", "transition"].includes(prop.name.text)) {
              warn(prop, `CSS の ${prop.name.text} は書き出しに反映されません。合図から動きを計算してください`);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return warnings;
};
