<?xml version="1.0"?>
<!--
  Turns what "mvn help:effective-pom" writes into lines of fields with tabs between them:
    project     group, name, version
    dependency  group, name, version, scope, type
    plugin      group, name, version
    repository  id, address
  Each line belongs to the project before it.
-->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:m="http://maven.apache.org/POM/4.0.0">
  <xsl:output method="text" encoding="UTF-8"/>
  <xsl:template match="/">
    <xsl:for-each select="//m:project[not(ancestor::m:project)]">
      <xsl:value-of select="concat('project&#9;', normalize-space(m:groupId), '&#9;', normalize-space(m:artifactId), '&#9;', normalize-space(m:version), '&#10;')"/>
      <xsl:for-each select="m:dependencies/m:dependency">
        <xsl:value-of select="concat('dependency&#9;', normalize-space(m:groupId), '&#9;', normalize-space(m:artifactId), '&#9;', normalize-space(m:version), '&#9;', normalize-space(m:scope), '&#9;', normalize-space(m:type), '&#10;')"/>
      </xsl:for-each>
      <xsl:for-each select="m:build/m:plugins/m:plugin">
        <xsl:value-of select="concat('plugin&#9;', substring('org.apache.maven.plugins', 1, 24 * number(not(m:groupId))), normalize-space(m:groupId), '&#9;', normalize-space(m:artifactId), '&#9;', normalize-space(m:version), '&#10;')"/>
      </xsl:for-each>
      <xsl:for-each select="m:repositories/m:repository">
        <xsl:value-of select="concat('repository&#9;', normalize-space(m:id), '&#9;', normalize-space(m:url), '&#10;')"/>
      </xsl:for-each>
    </xsl:for-each>
  </xsl:template>
</xsl:stylesheet>
